const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { verifyPaymentSignature, checkoutFingerprint, fetchCapturedPayment, storedOrderId, validateReplay } = require('../src/services/paymentVerification');

const ids = { orderId: 'order_fixture', paymentId: 'pay_fixture' };
const userId = 'test-customer';
const secret = 'fixture-only';
const bag = [{ productId: 'watch', qty: 2, selectedVariant: { sku: 'BRASS' } }];
const fingerprint = checkoutFingerprint(bag, 'SAVE');
const order = {
  id: ids.orderId, amount: 11800, currency: 'INR',
  notes: { userId, serverVerified: 'true', checkoutFingerprint: fingerprint },
};
const payment = {
  id: ids.paymentId, order_id: ids.orderId, amount: 11800,
  currency: 'INR', status: 'captured', amount_refunded: 0,
};

function provider(orderChanges = {}, paymentChanges = {}) {
  return {
    orders: { fetch: async () => ({ ...order, ...orderChanges }) },
    payments: { fetch: async () => ({ ...payment, ...paymentChanges }) },
  };
}

test('verifies a signed checkout response and rejects invalid signatures', () => {
  const details = {
    razorpay_order_id: ids.orderId, razorpay_payment_id: ids.paymentId,
    razorpay_signature: createHmac('sha256', secret).update(ids.orderId + '|' + ids.paymentId).digest('hex'),
  };
  assert.deepEqual(verifyPaymentSignature(details, secret), ids);
  assert.throws(() => verifyPaymentSignature(details, 'different-fixture-secret'), /verification failed/);
  assert.throws(() => verifyPaymentSignature({ ...details, razorpay_signature: 'short' }, secret), /Invalid/);
});

test('requires a matching capture, owner, checkout, currency and integer paise amount', async () => {
  assert.equal((await fetchCapturedPayment(provider(), ids, userId, fingerprint)).amount, 11800);
  await assert.rejects(fetchCapturedPayment(provider(), ids, 'another-customer', fingerprint), /does not match/);
  await assert.rejects(fetchCapturedPayment(provider(), ids, userId, checkoutFingerprint(bag, 'OTHER')), /does not match/);
  for (const changes of [{ status: 'authorized' }, { amount_refunded: 1 }, { order_id: 'order_other' }]) {
    await assert.rejects(fetchCapturedPayment(provider({}, changes), ids, userId, fingerprint), /capture/);
  }
  for (const changes of [{ currency: 'USD' }, { amount: 100 }, { amount: 11800.1 }]) {
    await assert.rejects(fetchCapturedPayment(provider({}, changes), ids, userId, fingerprint), /amount or currency/);
  }
});

test('retries reuse an order ID and only its matching owner and request can replay it', () => {
  const requestKey = 'fixture-request-key';
  assert.equal(storedOrderId(userId, ids.orderId), storedOrderId('another-customer', ids.orderId));
  assert.notEqual(storedOrderId(userId, null, requestKey), storedOrderId('another-customer', null, requestKey));
  const saved = { userId, razorpayDetails: { paymentId: ids.paymentId }, requestFingerprint: fingerprint };
  assert.doesNotThrow(() => validateReplay(saved, userId, ids.paymentId));
  assert.doesNotThrow(() => validateReplay(saved, userId, null, fingerprint));
  assert.throws(() => validateReplay(saved, 'another-customer', ids.paymentId), /already in use/);
  assert.throws(() => validateReplay(saved, userId, 'pay_other'), /already in use/);
  assert.throws(() => validateReplay(saved, userId, null, 'changed'), /already in use/);
});
