const express = require('express');
const router = express.Router();
const { db, admin } = require('../config/firebase');
const { evaluateCoupon } = require('../services/couponPricing');
const { verifyToken, verifyAdmin } = require('../middleware/verifyToken');

/**
 * GET /api/coupons
 * Public: Get all active coupons (for display on product page)
 */
router.get('/', async (req, res) => {
  try {
    const snapshot = await db.collection('coupons').get();
    const coupons = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json({ coupons });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch coupons' });
  }
});

class CouponError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * POST /api/coupons/apply
 * Public: Validate a coupon and return adjusted totals
 */
router.post('/apply', async (req, res) => {
  try {
    const { couponCode, cartTotal } = req.body || {};
    if (typeof couponCode !== 'string' || cartTotal === undefined) {
      return res.status(400).json({ error: 'couponCode and cartTotal are required' });
    }

    const normalizedCode = couponCode.trim().toUpperCase();
    const numericCartTotal = Number(cartTotal);

    if (!normalizedCode) {
      return res.status(400).json({ error: 'Invalid coupon code' });
    }
    if (!Number.isFinite(numericCartTotal) || numericCartTotal <= 0) {
      return res.status(400).json({ error: 'cartTotal must be a positive number' });
    }

    const couponSnap = await db
      .collection('coupons')
      .where('code', '==', normalizedCode)
      .limit(1)
      .get();

    if (couponSnap.empty) {
      return res.status(404).json({ error: 'Invalid code' });
    }

    const couponRef = couponSnap.docs[0].ref;

    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(couponRef);
      if (!snapshot.exists) {
        throw new CouponError('Invalid code', 404);
      }

      const coupon = snapshot.data();

      const verdict = evaluateCoupon(coupon, numericCartTotal);
      if (verdict.error) throw new CouponError(verdict.error);
      const { discountAmount, discountType, discountValue, minimumSpend, expiry: expiryDate, limit, used } = verdict;
      const finalPrice = Number((numericCartTotal - discountAmount).toFixed(2));

      return {
        success: true,
        message: 'Coupon applied',
        coupon: {
          code: coupon.code,
          discountType,
          discountValue,
          minimumSpend,
          expiresAt: expiryDate ? expiryDate.toISOString() : null,
          remainingUses: limit !== null ? Math.max(0, limit - (used + 1)) : null,
        },
        breakdown: {
          originalTotal: numericCartTotal,
          discountAmount,
          finalPrice,
        },
      };
    });

    return res.json(result);
  } catch (err) {
    if (err instanceof CouponError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Coupon apply failed:', err);
    res.status(500).json({ error: 'Failed to validate coupon' });
  }
});

/**
 * POST /api/coupons
 * Admin: Create new coupon
 */
function readCouponFields(body) {
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const discountType = body.discountType || 'percentage';
  const discountValue = Number(body.discountValue ?? body.discount);
  const minimumSpend = Number(body.minimumSpend || 0);
  const maxRedemptions = Number(body.maxRedemptions || 0);
  if (!code || code.length > 64 || !['percentage', 'flat'].includes(discountType)
      || !Number.isFinite(discountValue) || discountValue <= 0 || (discountType === 'percentage' && discountValue > 100)
      || !Number.isFinite(minimumSpend) || minimumSpend < 0 || !Number.isSafeInteger(maxRedemptions) || maxRedemptions < 0) {
    throw new CouponError('Check the code, discount and limits.');
  }
  const fields = { code, discountType, discountValue, discount: discountValue, minimumSpend, maxRedemptions,
    description: typeof body.description === 'string' ? body.description.trim() : '' };
  if (typeof body.isActive === 'boolean') fields.isActive = body.isActive;
  if (body.expiry) {
    const expiry = new Date(`${body.expiry}T23:59:59.999Z`);
    if (!Number.isFinite(expiry.getTime()) || expiry.toISOString().slice(0, 10) !== body.expiry) {
      throw new CouponError('Invalid expiry date.');
    }
    fields.expiresAt = expiry;
  }
  return fields;
}

async function saveCoupon(req, res) {
  try {
    const fields = readCouponFields(req.body || {});
    const collection = db.collection('coupons');
    const editing = Boolean(req.params.id);
    const ref = editing ? collection.doc(req.params.id) : collection.doc();
    await db.runTransaction(async transaction => {
      const matches = await transaction.get(collection.where('code', '==', fields.code).limit(2));
      if (matches.docs.some(doc => doc.id !== ref.id)) throw new CouponError('This code already exists.', 409);
      if (editing) {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) throw new CouponError('Coupon not found.', 404);
        transaction.update(ref, fields);
      } else {
        transaction.set(ref, { isActive: false, ...fields, createdAt: admin.firestore.FieldValue.serverTimestamp() });
      }
    });
    return res.status(editing ? 200 : 201).json({ success: true, id: ref.id });
  } catch (error) {
    return res.status(error instanceof CouponError ? error.statusCode : 500)
      .json({ error: error instanceof CouponError ? error.message : 'Coupon could not be saved.' });
  }
}

router.post('/', verifyToken, verifyAdmin, saveCoupon);
router.put('/:id', verifyToken, verifyAdmin, saveCoupon);

/**
 * DELETE /api/coupons/:id
 * Admin: Delete coupon
 */
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    await db.collection('coupons').doc(req.params.id).delete();
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete coupon' });
  }
});

module.exports = router;
