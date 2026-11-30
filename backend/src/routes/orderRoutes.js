const express = require('express');
const router = express.Router();
const { createHash } = require('node:crypto');
const { PaymentError, verifyPaymentSignature, checkoutFingerprint, fetchCapturedPayment, storedOrderId, validateReplay } = require('../services/paymentVerification');
const razorpay = require('../config/razorpay');
const { db, admin } = require('../config/firebase');
const { verifyToken, verifyAdmin, requireEmailVerified } = require('../middleware/verifyToken');
const { evaluateCoupon } = require('../services/couponPricing');
const validateOrderPayload = require('../middleware/validateOrderPayload');

// ─── Constants ──────────────────────────────────────────────────────────────────
const { resolveServerPrice, computeSubtotal, computeServerTotals } = require('../services/orderPricing');
const PRICE_MISMATCH_TOLERANCE = 0; // Strict matching required

/**
 * POST /api/orders
 * Customer: Create a new order (COD or Online)
 * Body: { items, totalPrice, paymentMethod, shippingAddress }
 */

const generateDisplayId = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
};

class OrderError extends Error {
  constructor(message, statusCode = 400, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

const normalizeSku = (sku = '') => sku ? sku.toString().trim().toLowerCase() : '';

const EXCLUDED_VARIANT_KEYS = new Set([
  'sku',
  'stock',
  'price',
  'mrp',
  'cost',
  'id',
  '_id',
  'image',
  'images',
  'qty',
  'quantity'
]);

const buildComparableAttributes = (variant = {}) => {
  const normalized = {};
  const pushAttributes = (source = {}) => {
    if (!source || typeof source !== 'object') return;
    Object.entries(source).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.length) normalized[key.toLowerCase()] = trimmed.toLowerCase();
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        normalized[key.toLowerCase()] = String(value).toLowerCase();
      }
    });
  };

  pushAttributes(variant.attributes);
  pushAttributes(variant.options);

  Object.entries(variant || {}).forEach(([key, value]) => {
    if (EXCLUDED_VARIANT_KEYS.has(key)) return;
    if (value === undefined || value === null) return;
    if (typeof value === 'object') return;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length) normalized[key.toLowerCase()] = trimmed.toLowerCase();
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      normalized[key.toLowerCase()] = String(value).toLowerCase();
    }
  });

  return normalized;
};

const resolveVariantMatch = (variants = [], requestedVariant = {}, fallbackSku) => {
  const variantList = Array.isArray(variants) ? variants : [];
  if (!variantList.length) {
    return null;
  }

  const requestedSku = normalizeSku((requestedVariant && requestedVariant.sku) || fallbackSku);
  if (requestedSku) {
    const variantIndex = variantList.findIndex(v => normalizeSku(v.sku) === requestedSku);
    if (variantIndex !== -1) {
      return { variant: variantList[variantIndex], index: variantIndex };
    }
  }

  if (requestedVariant) {
    const requestedAttrs = buildComparableAttributes(requestedVariant);
    if (Object.keys(requestedAttrs).length) {
      const variantIndex = variantList.findIndex(variant => {
        const variantAttrs = buildComparableAttributes(variant);
        const keys = Object.keys(requestedAttrs);
        return keys.length && keys.every(key => variantAttrs[key] === requestedAttrs[key]);
      });

      if (variantIndex !== -1) {
        return { variant: variantList[variantIndex], index: variantIndex };
      }
    }
  }

  return null;
};

const mapOrderItems = (items = []) => items.map((rawItem, index) => {
  const productId = String(rawItem.productId || rawItem.id || '').trim();
  const selectedVariant = rawItem.selectedVariant || rawItem.variants || null;
  const fallbackSku = selectedVariant && selectedVariant.sku ? selectedVariant.sku : null;
  const priceRaw = Number(rawItem.priceAtPurchase ?? rawItem.price ?? 0);
  const qtyRaw = Number(rawItem.qty ?? rawItem.quantity ?? 1);
  const priceAtPurchase = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;
  const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;

  const resolvedSku = rawItem.sku || fallbackSku || `CHX-${productId.slice(0, 6)}`;

  return {
    productId,
    name: String(rawItem.name || `Item ${index + 1}`),
    image: String(rawItem.image || ''),
    selectedVariant,
    priceAtPurchase,
    qty,
    sku: String(resolvedSku),
    variantLabel: String(rawItem.variantLabel || rawItem.variant || 'Standard Model')
  };
});

const logOrderEvent = (message, meta = {}) => {
  console.info(`[Order] ${message}`, meta);
};

const resolveServerCoupon = async (transaction, couponCode, subtotal) => {
  if (!couponCode || typeof couponCode !== 'string') return null;
  const normalizedCode = couponCode.trim().toUpperCase();
  if (!normalizedCode) return null;

  const query = db.collection('coupons').where('code', '==', normalizedCode).limit(1);
  const couponSnap = await (transaction ? transaction.get(query) : query.get());

  if (couponSnap.empty) {
    logOrderEvent('Coupon not found during order', { couponCode: normalizedCode });
    return null; // silently ignore — order proceeds without discount
  }

  const couponDoc = couponSnap.docs[0];
  const coupon = couponDoc.data();

  const verdict = evaluateCoupon(coupon, subtotal);
  if (verdict.error) return null;
  const { discountAmount, discountType, discountValue, limit: usageLimit } = verdict;

  // Increment usage counter inside the same transaction
  if (transaction && usageLimit !== null) {
    const usageField = coupon.redemptionCount !== undefined
      ? 'redemptionCount'
      : coupon.timesUsed !== undefined
        ? 'timesUsed'
        : 'usageCount';
    transaction.update(couponDoc.ref, {
      [usageField]: admin.firestore.FieldValue.increment(1),
      lastRedemptionAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }

  return {
    code: coupon.code,
    discountAmount,
    discountType,
    discountValue,
  };
};

// ─── Helper: compute server-side totals from items array ────────────────────
router.post('/', verifyToken, requireEmailVerified, validateOrderPayload, async (req, res) => {
  const { items, totalAmount: clientTotal, paymentMethod, shippingAddress, couponCode } = req.orderPayload;
  const isCod = paymentMethod === 'cod';
  const suffix = generateDisplayId();
  const orderDisplayId = `ORD-${suffix}`;
  const invoiceId = `INV-${suffix}`;

  logOrderEvent('Incoming order request', {
    userId: req.user.uid,
    itemCount: items.length,
    clientTotal,
    paymentMethod,
    couponCode: couponCode || 'none',
    addressKeys: Object.keys(shippingAddress || {})
  });

  try {
    const paymentIds = isCod ? null : verifyPaymentSignature(req.body.razorpayDetails, process.env.RAZORPAY_KEY_SECRET);
    const requestKey = isCod ? req.body.orderRequestKey : null;
    const fixedId = storedOrderId(req.user.uid, paymentIds?.orderId, requestKey);
    const fingerprint = checkoutFingerprint(items, couponCode);
    const requestFingerprint = isCod && requestKey
      ? createHash('sha256').update(JSON.stringify([fingerprint, shippingAddress])).digest('hex') : null;
    let verifiedPayment;
    const result = await db.runTransaction(async (transaction) => {
      const orders = db.collection('orders');
      const orderRef = fixedId ? orders.doc(fixedId) : orders.doc();
      let existing = fixedId ? await transaction.get(orderRef) : null;
      if (paymentIds && !existing?.exists) {
        const legacy = await transaction.get(orders.where('razorpayDetails.orderId', '==', paymentIds.orderId).limit(1));
        existing = legacy.docs[0];
      }
      if (existing?.exists) {
        const saved = existing.data();
        validateReplay(saved, req.user.uid, paymentIds?.paymentId, requestFingerprint);
        return { orderId: existing.id, orderDisplayId: saved.orderDisplayId || existing.id,
          serverTotal: saved.totalAmount ?? saved.totalPrice, replay: true };
      }
      const normalizedItems = mapOrderItems(items);
      const productCache = new Map();

      // ── Step 1: fetch all product docs inside the transaction ─────────────
      const ensureProductContext = async (productId) => {
        if (!productId) {
          throw new OrderError('Product identifier missing for one of the items.', 400);
        }

        if (!productCache.has(productId)) {
          const productRef = db.collection('products').doc(String(productId));
          const productDoc = await transaction.get(productRef);

          if (!productDoc.exists) {
            throw new OrderError(`Product ${productId} not found.`, 404);
          }

          productCache.set(productId, {
            ref: productRef,
            data: {
              ...productDoc.data(),
              variants: Array.isArray(productDoc.data().variants)
                ? productDoc.data().variants.map(v => ({ ...v }))
                : []
            }
          });
        }

        return productCache.get(productId);
      };

      // ── Step 2: validate stock + resolve SERVER price for every item ──────
      for (const item of normalizedItems) {
        const ctx = await ensureProductContext(item.productId);
        const productData = ctx.data;
        const variants = Array.isArray(productData.variants) ? productData.variants : [];
        const variantMatch = resolveVariantMatch(variants, item.selectedVariant, item.sku);

        // Resolve the REAL price from Firestore (not from the client)
        const serverPrice = resolveServerPrice(productData, variantMatch);
        if (serverPrice === null) {
          throw new OrderError(`Price not configured for product "${item.name}".`, 400);
        }

        // Attach the server-verified price to the item
        item.serverPrice = serverPrice;
        item.priceAtPurchase = serverPrice; // override any client-sent priceAtPurchase

        logOrderEvent('Price + stock validation', {
          productId: item.productId,
          clientPrice: item.priceAtPurchase,
          serverPrice,
          requestedSku: item.sku,
          matchedSku: variantMatch && variantMatch.variant ? variantMatch.variant.sku : null,
          qty: item.qty
        });

        if (!variantMatch && variants.length) {
          throw new OrderError(`Selected variant not found for ${item.name}.`, 404);
        }

        if (variantMatch) {
          const available = Number(variantMatch.variant.stock || 0);
          if (!Number.isSafeInteger(available) || available < item.qty) {
            throw new OrderError(`Insufficient stock for ${item.name}.`, 409, {
              requested: item.qty,
              available
            });
          }

          variants[variantMatch.index] = {
            ...variantMatch.variant,
            stock: available - item.qty
          };

          logOrderEvent('Variant stock updated', {
            productId: item.productId,
            sku: variantMatch.variant.sku,
            remainingStock: variants[variantMatch.index].stock
          });
        } else {
          const available = Number(productData.stock || 0);
          const totalRequested = item.qty;
          if (!Number.isSafeInteger(available) || available < totalRequested) {
            throw new OrderError(`Insufficient stock for ${item.name}.`, 409, {
              requested: totalRequested,
              available
            });
          }
        }

        const currentTotalStock = Number(productData.stock || 0);
        productData.stock = currentTotalStock - item.qty >= 0 ? currentTotalStock - item.qty : 0;
      }

      // ── Step 3: re-validate coupon server-side ────────────────────────────
      const rawSubtotal = computeSubtotal(normalizedItems);
      const couponResult = await resolveServerCoupon(transaction, couponCode, rawSubtotal);

      // ── Step 4: compute the AUTHORITATIVE server total ────────────────────
      const totals = computeServerTotals(normalizedItems, couponResult);

      // ── Step 5: log and compare against client-sent total ─────────────────
      logOrderEvent('Server price verification', {
        clientTotal,
        serverTotal: totals.grandTotal,
        subtotal: totals.subtotal,
        discount: totals.discountAmount,
        tax: Number(totals.tax.toFixed(2)),
        match: clientTotal === totals.grandTotal
      });

      if (clientTotal !== totals.grandTotal) {
        console.warn(
          `[Order] 🚨 PRICE MISMATCH DETECTED — userId=${req.user.uid} ` +
          `clientTotal=₹${clientTotal} serverTotal=₹${totals.grandTotal}`
        );
        // THROW specifically to trigger the mismatch return
        throw new OrderError("PRICE_UPDATED", 409, { serverTotal: totals.grandTotal });
      }

      // ── Step 6: build the order document with SERVER-VERIFIED data ────────
      const nowIso = new Date().toISOString();

      // Remove the temporary serverPrice field before persisting
      const persistedItems = normalizedItems.map(({ serverPrice, ...rest }) => rest);

      const orderData = {
        userId: req.user.uid,
        userEmail: req.user.email,
        items: persistedItems,
        // Use ONLY the server-calculated total — never the client value
        totalPrice: totals.grandTotal,
        totalAmount: totals.grandTotal,
        subtotal: totals.subtotal,
        taxAmount: Number(totals.tax.toFixed(2)),
        paymentMethod,
        shippingAddress,
        address: shippingAddress,
        status: isCod ? 'pending' : 'pending_payment',
        createdAt: nowIso,
        updatedAt: nowIso,
        orderDisplayId,
        invoiceId,
        // Price audit trail
        priceVerification: {
          clientSentTotal: clientTotal,
          serverCalculatedTotal: totals.grandTotal,
          mismatch: Math.abs(clientTotal - totals.grandTotal) > PRICE_MISMATCH_TOLERANCE,
          verifiedAt: nowIso
        }
      };

      // Persist coupon details if one was applied
      if (couponResult) {
        orderData.coupon = couponResult;
        orderData.discountAmount = couponResult.discountAmount;
      }

      if (paymentIds) {
        verifiedPayment ||= fetchCapturedPayment(razorpay, paymentIds, req.user.uid, fingerprint);
        const verification = await verifiedPayment;
        if (verification.amount !== totals.amountPaise) {
          throw new OrderError('Payment amount does not match order total.', 409);
        }
        orderData.status = 'paid';
        orderData.razorpayDetails = verification;
      }
      if (requestFingerprint) orderData.requestFingerprint = requestFingerprint;

      // ── Step 7: commit stock changes ──────────────────────────────────────
      productCache.forEach((ctx) => {
        transaction.update(ctx.ref, {
          stock: Math.max(0, Number(ctx.data.stock || 0)),
          variants: ctx.data.variants || [],
          updatedAt: nowIso
        });
      });

      transaction.set(orderRef, orderData);
      return { orderId: orderRef.id, orderDisplayId, serverTotal: totals.grandTotal };
    });

    return res.status(result.replay ? 200 : 201).json({
      success: true,
      orderId: result.orderId,
      orderDisplayId: result.orderDisplayId,
      serverTotal: result.serverTotal,
      message: 'Order placed successfully'
    });
  } catch (err) {
    const statusCode = err instanceof OrderError || err instanceof PaymentError ? err.statusCode : 500;
    logOrderEvent('Order creation error', {
      userId: req.user.uid,
      statusCode,
      message: err.message
    });
    const errorResponse = {
      success: false,
      error: statusCode === 500 ? 'Unable to place order.' : err.message
    };
    if (statusCode < 500 && err.details) {
      errorResponse.details = err.details;
    }
    return res.status(statusCode).json(errorResponse);
  }
});

/**
 * POST /api/orders/create-razorpay-order
 * Creates a Razorpay order with SERVER-VERIFIED pricing.
 * Body: { items: [...], couponCode?: string }
 * Returns: { razorpayOrderId, amount, currency, serverTotal }
 *
 * 🔐 Security: amount is calculated server-side from Firestore product prices.
 *    The frontend-sent amount is intentionally IGNORED.
 */
async function quoteOrder(items, couponCode) {
  if (!items.length || items.length > 100) throw new OrderError('Invalid order items.');
  if (items.some(item => !Number.isSafeInteger(Number(item?.qty ?? item?.quantity ?? 0)) || Number(item?.qty ?? item?.quantity ?? 0) < 1)) throw new OrderError('Order quantities must be positive whole numbers.');
  const normalizedItems = mapOrderItems(items);
  const products = new Map();
  const requestedUnits = new Map();
  for (const item of normalizedItems) {
    if (!item.productId) throw new OrderError('Every item must include a productId.');
    if (!products.has(item.productId)) {
      const product = await db.collection('products').doc(String(item.productId)).get();
      if (!product.exists) throw new OrderError('A product in the bag is unavailable.', 404);
      products.set(item.productId, product.data());
    }
    const product = products.get(item.productId);
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variant = resolveVariantMatch(variants, item.selectedVariant, item.sku);
    if (variants.length && !variant) throw new OrderError('A selected variant is unavailable.', 409);
    const stockKey = JSON.stringify([item.productId, variant?.index ?? null]);
    const requested = (requestedUnits.get(stockKey) || 0) + item.qty;
    const available = Number((variant ? variant.variant.stock : product.stock) || 0);
    if (!Number.isSafeInteger(available) || requested > available) {
      throw new OrderError('Insufficient stock for a watch in your bag.', 409);
    }
    requestedUnits.set(stockKey, requested);
    item.serverPrice = resolveServerPrice(product, variant);
    if (item.serverPrice === null) throw new OrderError('A product price is unavailable.');
  }
  const coupon = await resolveServerCoupon(null, couponCode, computeSubtotal(normalizedItems));
  return {
    ...computeServerTotals(normalizedItems, coupon),
    couponApplied: Boolean(coupon),
    lines: normalizedItems.map(item => ({ unitPrice: item.serverPrice, quantity: item.qty })),
  };
}

router.post('/quote', verifyToken, requireEmailVerified, async (req, res) => {
  const { items, couponCode } = req.body || {};
  if (!Array.isArray(items) || !items.length || items.length > 100) return res.status(400).json({ error: 'Invalid order items.' });
  try {
    return res.json(await quoteOrder(items, couponCode));
  } catch (error) {
    return res.status(error instanceof OrderError ? error.statusCode : 500)
      .json({ error: error instanceof OrderError ? error.message : 'Unable to price your order.' });
  }
});

router.post('/create-razorpay-order', verifyToken, requireEmailVerified, async (req, res) => {
  try {
    const { items, couponCode, expectedAmountPaise } = req.body;

    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Items array is required for secure pricing' });
    }

    const totals = await quoteOrder(items, couponCode);
    const { subtotal, discountAmount, tax, grandTotal: serverTotal } = totals;
    if (expectedAmountPaise !== undefined && expectedAmountPaise !== totals.amountPaise) {
      return res.status(409).json({ error: 'PRICE_UPDATED', serverTotal });
    }

    logOrderEvent('Razorpay order — server-priced', {
      userId: req.user.uid,
      subtotal,
      discount: discountAmount,
      tax: Number(tax.toFixed(2)),
      serverTotal
    });

    let order;
    try {
      order = await razorpay.orders.create({
        amount: totals.amountPaise,
        currency: 'INR',
        receipt: `rcpt_${Date.now().toString(36)}`,
        notes: {
          userId: req.user.uid,
          email: req.user.email,
          serverVerified: true,
          checkoutFingerprint: checkoutFingerprint(items, couponCode),
        },
      });
    } catch (razorpayError) {
      const statusCode = Number(razorpayError?.statusCode);
      if (statusCode === 401) {
        console.error('Razorpay authentication failed. Check that RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are a matching pair in the same mode.');
        return res.status(502).json({
          error: 'Payment provider authentication failed. Check the Razorpay key configuration.',
          code: 'RAZORPAY_AUTH_FAILED'
        });
      }
      throw razorpayError;
    }

    res.json({
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      serverTotal,
    });
  } catch (err) {
    if (err instanceof OrderError) return res.status(err.statusCode).json({ error: err.message });
    console.error('Razorpay order creation failed:', err.statusCode || err.name);
    res.status(500).json({ error: 'Failed to create payment order' });
  }
});

/**
 * POST /api/orders/verify-payment
 * Verifies the Standard Checkout response without marking an order paid.
 * The final /api/orders request repeats verification before creating the order.
 */
router.post('/verify-payment', verifyToken, requireEmailVerified, async (req, res) => {
  try {
    const paymentIds = verifyPaymentSignature({
      razorpay_order_id: req.body?.razorpay_order_id || req.body?.razorpayOrderId,
      razorpay_payment_id: req.body?.razorpay_payment_id || req.body?.razorpayPaymentId,
      razorpay_signature: req.body?.razorpay_signature || req.body?.razorpaySignature,
    }, process.env.RAZORPAY_KEY_SECRET);
    const verification = await fetchCapturedPayment(razorpay, paymentIds, req.user.uid);

    return res.json({ success: true, payment: verification });
  } catch (error) {
    const statusCode = error instanceof PaymentError ? error.statusCode : 502;
    console.error('[Razorpay] Payment verification failed:', statusCode);
    return res.status(statusCode).json({
      success: false,
      error: error instanceof PaymentError ? error.message : 'Payment verification failed',
    });
  }
});

/**
 * GET /api/orders/admin/all
 * Admin: Get all orders from Firestore, sorted by date desc
 * Query params: ?status=paid&limit=20&page=1
 */
router.get('/admin/all', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { status, limit = 20 } = req.query;

    let query = db.collection('orders').orderBy('createdAt', 'desc').limit(parseInt(limit));
    if (status && status !== 'all') {
      query = db.collection('orders').where('status', '==', status).orderBy('createdAt', 'desc').limit(parseInt(limit));
    }

    const snapshot = await query.get();
    const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json({ orders, total: orders.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch orders', details: err.message });
  }
});

/**
 * POST /api/orders/admin/migrate-enterprise-ids
 * Admin: Normalize legacy order & invoice identifiers to ORD-/INV- format
 * Body: { dryRun?: boolean, batchSize?: number }
 */
router.post('/admin/migrate-enterprise-ids', verifyToken, verifyAdmin, async (req, res) => {
  const { dryRun = false, batchSize = 200 } = req.body || {};

  try {
    const snapshot = await db.collection('orders').get();
    if (snapshot.empty) {
      return res.json({
        success: true,
        migratedCount: 0,
        message: 'No orders found to migrate.',
        instructions: [
          'Create a Firestore export before running migrations.',
          'Re-run this endpoint after new legacy data is imported.'
        ],
      });
    }

    const existingIds = new Set(snapshot.docs.map(doc => doc.id));
    const legacyOrders = snapshot.docs
      .map(doc => ({
        id: doc.id,
        ref: doc.ref,
        data: doc.data() || {},
      }))
      .filter(entry => !String(entry.id).startsWith('ORD-'));

    if (!legacyOrders.length) {
      return res.json({
        success: true,
        migratedCount: 0,
        message: 'All orders already use enterprise IDs for document IDs.',
      });
    }

    const normalizedBatchSize = Math.min(
      Math.max(parseInt(batchSize, 10) || 200, 1),
      200
    ); // 200 => 400 writes (set+delete) per batch

    const allocateEnterpriseIds = () => {
      let suffix = '';
      let candidateDocId = '';
      do {
        suffix = generateDisplayId();
        candidateDocId = `ORD-${suffix}`;
      } while (existingIds.has(candidateDocId));
      existingIds.add(candidateDocId);
      return {
        orderDocId: candidateDocId,
        invoiceId: `INV-${suffix}`,
      };
    };

    if (dryRun) {
      return res.json({
        success: true,
        dryRun: true,
        legacyCount: legacyOrders.length,
        sample: legacyOrders.slice(0, 5).map(entry => ({
          legacyDocId: entry.id,
          orderDisplayId: entry.data.orderDisplayId || null,
          invoiceId: entry.data.invoiceId || null,
        })),
        instructions: [
          'Review the sample payload above.',
          'Take a Firestore backup (Console export or gcloud firestore export).',
          'Re-run with { dryRun: false } during a low-traffic window.',
        ],
      });
    }

    let migratedCount = 0;
    let batchesCommitted = 0;
    const nowIso = new Date().toISOString();

    for (let i = 0; i < legacyOrders.length; i += normalizedBatchSize) {
      const chunk = legacyOrders.slice(i, i + normalizedBatchSize);
      const batch = db.batch();

      chunk.forEach(entry => {
        const { orderDocId, invoiceId } = allocateEnterpriseIds();
        const newRef = db.collection('orders').doc(orderDocId);
        const payload = {
          ...entry.data,
          orderDisplayId: entry.data.orderDisplayId?.startsWith('ORD-')
            ? entry.data.orderDisplayId
            : orderDocId,
          invoiceId: entry.data.invoiceId?.startsWith('INV-')
            ? entry.data.invoiceId
            : invoiceId,
          id: orderDocId,
          legacyOrderDocId: entry.id,
          enterpriseIdMigratedAt: nowIso,
        };

        batch.set(newRef, payload, { merge: false });
        batch.delete(entry.ref);
      });

      await batch.commit();
      batchesCommitted += 1;
      migratedCount += chunk.length;
      console.info(`[OrderMigration] Batch ${batchesCommitted} committed (${chunk.length * 2} writes)`);
    }

    return res.json({
      success: true,
      migratedCount,
      totalLegacyOrders: legacyOrders.length,
      batchesCommitted,
      instructions: [
        'Confirm automated reports reference the new document IDs.',
        'Communicate the migration completion to the ops team before resuming promotions.',
      ],
    });
  } catch (err) {
    console.error('Order ID migration failed:', err);
    res.status(500).json({ error: 'Failed to normalize order identifiers' });
  }
});

/**
 * PATCH /api/orders/admin/:orderId/status
 * Admin: Update order status
 * Body: { status: 'paid' | 'shipped' | 'delivered' | 'cancelled' }
 */
router.patch('/admin/:orderId/status', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    await db.collection('orders').doc(orderId).update({
      status,
      updatedAt: new Date().toISOString(),
    });

    res.json({ success: true, message: `Order status updated to ${status}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

/**
 * GET /api/orders/my
 * Customer: Get current user's orders
 */
router.get('/my', verifyToken, async (req, res) => {
  try {
    const snapshot = await db.collection('orders')
      .where('userId', '==', req.user.uid)
      .get();
    const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json({ orders });
  } catch (err) {
    console.error('Fetch my orders error:', err);
    res.status(500).json({ error: 'Failed to fetch your orders', details: err.message });
  }
});

const isAdminUser = async (uid) => {
  if (!uid) return false;
  try {
    const userDoc = await db.collection('users').doc(uid).get();
    return userDoc.exists && userDoc.data().role === 'admin';
  } catch (err) {
    console.warn('Failed to resolve user role', err.message);
    return false;
  }
};

router.patch('/:orderId/cancel', verifyToken, async (req, res) => {
  const { orderId } = req.params;
  if (!orderId) {
    return res.status(400).json({ success: false, error: 'Order ID is required' });
  }

  const adminAccess = await isAdminUser(req.user.uid);
  try {
    await db.runTransaction(async (transaction) => {
      const orderRef = db.collection('orders').doc(orderId);
      const orderDoc = await transaction.get(orderRef);
      if (!orderDoc.exists) {
        throw new OrderError('Order not found', 404);
      }

      const orderData = orderDoc.data();
      const userOwnsOrder = orderData.userId === req.user.uid;

      if (!userOwnsOrder && !adminAccess) {
        throw new OrderError('You are not authorized to cancel this order', 403);
      }

      if (orderData.status === 'cancelled') {
        throw new OrderError('Order already cancelled', 400);
      }

      if (orderData.status === 'delivered') {
        throw new OrderError('Delivered orders cannot be cancelled', 400);
      }

      const nowIso = new Date().toISOString();
      const productCache = new Map();

      for (const item of orderData.items || []) {
        if (!item?.productId || !item?.qty) continue;
        const productId = String(item.productId);
        if (!productCache.has(productId)) {
          const productRef = db.collection('products').doc(productId);
          const productDoc = await transaction.get(productRef);
          if (!productDoc.exists) {
            console.warn('[Cancel] Product missing for order item', productId);
            continue;
          }
          productCache.set(productId, {
            ref: productRef,
            data: {
              ...productDoc.data(),
              variants: Array.isArray(productDoc.data().variants)
                ? productDoc.data().variants.map(v => ({ ...v }))
                : []
            }
          });
        }

        const ctx = productCache.get(productId);
        const variants = ctx.data.variants || [];
        const restoredQty = Number(item.qty) || 0;

        const variantMatch = resolveVariantMatch(variants, item.selectedVariant, item.sku);
        if (variantMatch) {
          const currentVariantStock = Number(variantMatch.variant.stock || 0);
          variants[variantMatch.index] = {
            ...variantMatch.variant,
            stock: currentVariantStock + restoredQty
          };
        }

        const currentStock = Number(ctx.data.stock || 0);
        ctx.data.stock = currentStock + restoredQty;
      }

      productCache.forEach((ctx) => {
        transaction.update(ctx.ref, {
          stock: Math.max(0, Number(ctx.data.stock || 0)),
          variants: ctx.data.variants || [],
          updatedAt: nowIso
        });
      });

      transaction.update(orderRef, {
        status: 'cancelled',
        cancelledAt: nowIso,
        updatedAt: nowIso,
        refundStatus: orderData.paymentMethod === 'online' ? 'pending' : orderData.refundStatus || 'not_applicable'
      });
    });

    return res.json({ success: true, message: 'Order cancelled successfully' });
  } catch (error) {
    const status = error instanceof OrderError ? error.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: error.message || 'Unable to cancel order'
    });
  }
});

router.post('/:orderId/return', verifyToken, async (req, res) => {
  const { orderId } = req.params;
  const { reason, description } = req.body || {};
  if (!orderId) {
    return res.status(400).json({ success: false, error: 'Order ID is required' });
  }
  if (!reason || typeof reason !== 'string') {
    return res.status(400).json({ success: false, error: 'Return reason is required' });
  }

  try {
    let updatedOrder = null;
    await db.runTransaction(async (transaction) => {
      const orderRef = db.collection('orders').doc(orderId);
      const orderDoc = await transaction.get(orderRef);
      if (!orderDoc.exists) {
        throw new OrderError('Order not found', 404);
      }

      const orderData = orderDoc.data();
      if (orderData.userId !== req.user.uid) {
        throw new OrderError('You are not authorized to request a return for this order', 403);
      }
      if (orderData.status !== 'delivered') {
        throw new OrderError('Return can only be requested after delivery', 400);
      }
      if (orderData.returnStatus && orderData.returnStatus !== 'rejected') {
        throw new OrderError('Return request already submitted', 400);
      }

      const deliveredAt = orderData.deliveredAt ? new Date(orderData.deliveredAt) : null;
      const fallbackDate = orderData.updatedAt || orderData.createdAt || new Date().toISOString();
      const referenceDate = deliveredAt || new Date(fallbackDate);
      const diffDays = (Date.now() - referenceDate.getTime()) / (1000 * 60 * 60 * 24);
      if (Number.isNaN(diffDays) || diffDays > 7) {
        throw new OrderError('Return window has expired', 400);
      }

      const nowIso = new Date().toISOString();
      updatedOrder = {
        returnRequested: true,
        returnRequestedAt: nowIso,
        returnStatus: 'pending',
        returnReason: reason,
        returnDescription: description || '',
        refundStatus: orderData.paymentMethod === 'online' ? (orderData.refundStatus || 'pending') : orderData.refundStatus || 'not_applicable'
      };

      transaction.update(orderRef, {
        ...updatedOrder,
        updatedAt: nowIso
      });
    });

    return res.json({
      success: true,
      message: 'Return request submitted',
      order: {
        id: orderId,
        ...updatedOrder
      }
    });
  } catch (error) {
    const status = error instanceof OrderError ? error.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: error.message || 'Unable to submit return request'
    });
  }
});

module.exports = router;
