const crypto = require('node:crypto');

class PaymentError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validId = (value, prefix) => typeof value === 'string' && value.startsWith(prefix) && /^[a-zA-Z0-9_]{5,100}$/.test(value);

function verifyPaymentSignature(details, secret) {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = details || {};
  if (!validId(orderId, 'order_') || !validId(paymentId, 'pay_') || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw new PaymentError('Invalid Razorpay payment details.');
  }
  if (!secret) throw new PaymentError('Payment verification unavailable.', 503);
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    throw new PaymentError('Payment verification failed.');
  }
  return { orderId, paymentId };
}

function checkoutFingerprint(items, couponCode) {
  const selections = items.map(item => {
    const variant = item.selectedVariant || item.variants || {};
    return [
      String(item.productId || item.id || '').trim(), Number(item.qty ?? item.quantity),
      String(variant.sku || item.sku || '').trim().toLowerCase(),
      String(variant.size || variant.dialSize || ''), String(variant.color || variant.colorName || ''), String(variant.strap || ''),
    ];
  });
  return digest([selections.map(selection => JSON.stringify(selection)).sort(), String(couponCode || '').trim().toUpperCase()]);
}

async function fetchCapturedPayment(razorpay, ids, userId, fingerprint) {
  const [order, payment] = await Promise.all([
    razorpay.orders.fetch(ids.orderId), razorpay.payments.fetch(ids.paymentId),
  ]);
  const notes = order.notes || {};
  const verified = notes.serverVerified === true || notes.serverVerified === 'true';
  if (order.id !== ids.orderId || String(notes.userId || '') !== String(userId) || !verified || notes.legacy ||
      (fingerprint && notes.checkoutFingerprint && notes.checkoutFingerprint !== fingerprint)) {
    throw new PaymentError('Payment order does not match this checkout.');
  }
  if (payment.id !== ids.paymentId || payment.order_id !== ids.orderId || payment.status !== 'captured' ||
      Number(payment.amount_refunded || 0) !== 0) {
    throw new PaymentError('Payment capture could not be confirmed.', 409);
  }
  if (order.currency !== 'INR' || payment.currency !== order.currency ||
      !Number.isSafeInteger(payment.amount) || payment.amount <= 0 || payment.amount !== order.amount) {
    throw new PaymentError('Payment amount or currency does not match the payment order.');
  }
  return { ...ids, amount: payment.amount, currency: payment.currency, status: payment.status };
}

function storedOrderId(userId, paymentOrderId, requestKey) {
  if (paymentOrderId) return 'payment-' + digest(paymentOrderId);
  if (!requestKey) return null;
  if (typeof requestKey !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(requestKey)) {
    throw new PaymentError('Invalid order request key.');
  }
  return 'request-' + digest([userId, requestKey]);
}

function validateReplay(order, userId, paymentId, requestFingerprint) {
  if (order.userId !== userId || (paymentId && order.razorpayDetails?.paymentId !== paymentId) ||
      (!paymentId && order.requestFingerprint !== requestFingerprint)) {
    throw new PaymentError('This order request is already in use.', 409);
  }
}

module.exports = { PaymentError, verifyPaymentSignature, checkoutFingerprint, fetchCapturedPayment, storedOrderId, validateReplay };
