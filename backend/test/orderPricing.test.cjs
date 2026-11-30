const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveServerPrice, computeServerTotals, computeSubtotal } = require('../src/services/orderPricing');
const { evaluateCoupon } = require('../src/services/couponPricing');

test('storefront and server agree on base, variant, valid, invalid and expired deal prices', async () => {
  const { displayUnitPrice } = await import('../../frontend/src/utils/orderAmounts.js');
  const now = Date.parse('2026-11-30T10:00:00Z');
  const deal = { price: 1000, isOnDeal: true, dealPrice: 750 };
  const cases = [
    [{ price: 450 }, null, 450], [deal, null, 750],
    [{ ...deal, isOnDeal: false }, null, 1000],
    [{ ...deal, dealPrice: 1500 }, null, 1000],
    [{ ...deal, dealEndsAt:'2026-11-29T00:00:00Z' }, null, 1000],
    [{ ...deal, variants:[{price: 850}] }, null, 1000],
    [deal, { price: 850 }, 850],
    [deal, { price: 0 }, 750],
    [deal, {}, 750],
    [{ ...deal, dealEndsAt: '2026-11-29T00:00:00Z' }, {}, 1000],
    [{ price:10.075 }, null, 10.08],
  ];
  for (const [product, variant, price] of cases) {
    assert.equal(resolveServerPrice(product, variant && {variant}, now), price);
    assert.equal(displayUnitPrice(product, variant, now), price);
  }
  assert.equal(resolveServerPrice({price:0, dealPrice:100, isOnDeal:true}, null), null);
});

test('quantity, coupon, GST and Razorpay paise use only server-verified unit prices', () => {
  const items = [{serverPrice: 125.55, priceAtPurchase: .01, qty: 3}];
  const subtotal = computeSubtotal(items);
  const coupon = evaluateCoupon({isActive: true, discountType:'percentage',discountValue:10}, subtotal);
  assert.deepEqual(computeServerTotals(items,coupon), {
    subtotal:376.65, discountAmount:37.67, discountedSubtotal:338.98, tax:61.02, grandTotal:400, amountPaise:40000
  });
});

test('fixed coupons cap at subtotal and inactive, expired and exhausted coupons are rejected', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  const coupon = { isActive:true, discountType:'flat', discountValue:500, expiryDate:'2026-11-30' };
  assert.equal(evaluateCoupon(coupon,250,now).discountAmount,250);
  assert.equal(evaluateCoupon({...coupon, expiresAt:'2026-11-30T09:00:00Z'},250,now).error,'Coupon expired');
  assert.equal(evaluateCoupon({...coupon, isActive:false},250,now).error,'Coupon inactive');
  assert.equal(evaluateCoupon({...coupon, usageLimit:1,timesUsed:1},250,now).error,'Coupon usage limit reached');
  assert.match(evaluateCoupon({...coupon, minimumSpend:251},250,now).error,/Minimum spend/);
});

test('invoice and receipt use saved order amounts and leave missing history unknown', async () => {
  const { readStoredAmounts } = await import('../../frontend/src/utils/orderAmounts.js');
  assert.deepEqual(readStoredAmounts({ subtotal:1000, coupon:{discountAmount:100}, taxAmount:162,
    totalAmount:1062, totalPrice:1180 }),
  { subtotal:1000, discount:100, tax:162, total:1062 });
  assert.deepEqual(readStoredAmounts({ totalPrice:'399.99',items:[{price:9999,qty:2}] }),
    { subtotal:null, discount:null, tax:null, total:399.99 });
  assert.deepEqual(readStoredAmounts({ totalAmount:0, totalPrice:799, taxAmount:0 }),
    { subtotal:null, discount:null, tax:0, total:0 });
});

test('Firestore deployment configuration declares the exact reviews composite index', () => {
  const config = require('../../firebase.json');
  const { indexes } = require('../../firestore.indexes.json');
  assert.equal(config.firestore.indexes, 'firestore.indexes.json');
  assert.ok(indexes.some(index => index.collectionGroup === 'reviews' && index.queryScope === 'COLLECTION'
    && JSON.stringify(index.fields) === JSON.stringify([{ fieldPath:'productId', order:'ASCENDING' }, { fieldPath:'createdAt', order:'DESCENDING' }])));
});

test('order payload rejects invalid quantities and accepts legacy whole-number quantity', () => {
  const validateOrderPayload = require('../src/middleware/validateOrderPayload');
  function run(items) {
    const req = { body: { items, paymentMethod: 'cod', address: { city: 'Fixture City' } } };
    const res = {
      status(value) { this.code = value; return this; },
      json(value) { this.body = value; return this; },
    };
    const accepted = validateOrderPayload(req, res, () => true);
    return { accepted, res, req };
  }
  for (const qty of [0, -1, 1.25, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(run([{ productId: 'watch', qty }]).res.code, 400);
  }
  assert.equal(run(Array.from({length: 101}, () => ({id: 'watch', qty: 1}))).res.code, 400);
  assert.equal(run([{ id: 'watch', quantity: '2' }]).accepted, true);
});

test('checkout middleware requires verified customer email', () => {
  const { requireEmailVerified } = require('../src/middleware/verifyToken');
  const res = {
    status(value) { this.code = value; return this; },
    json() { return this; },
  };
  let allowed = false;
  const next = () => { allowed = true; };
  requireEmailVerified({ user: {} }, res, next);
  assert.equal(res.code, 403);
  assert.equal(allowed, false);
  requireEmailVerified({ user: {email_verified: true} }, res, next);
  assert.equal(allowed, true);
});
