const { toPaise } = require('./orderPricing');

function expiryDate(value) {
  if (!value) return null;
  const parsed = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) parsed.setUTCHours(23, 59, 59, 999);
  return parsed;
}

function evaluateCoupon(coupon, subtotal, now = Date.now()) {
  if (!coupon?.isActive) return { error: 'Coupon inactive' };
  const expiry = expiryDate(coupon.expiresAt || coupon.expiryDate || coupon.validTill || coupon.validUntil);
  if (expiry && expiry.getTime() < now) return { error: 'Coupon expired' };
  const minimumSpend = Number(coupon.minimumSpend || 0);
  if (subtotal < minimumSpend) return { error: `Minimum spend not met (₹${minimumSpend})` };
  const discountValue = Number(coupon.discountValue ?? coupon.discount ?? coupon.value ?? 0);
  if (!Number.isFinite(discountValue) || discountValue <= 0) return { error: 'Coupon has no discount configured' };
  const type = String(coupon.discountType || coupon.type || 'percentage').toLowerCase();
  const flat = ['flat', 'amount', 'flat_rate'].includes(type);
  const subtotalPaise = toPaise(subtotal);
  const discountPaise = Math.min(subtotalPaise, flat ? toPaise(discountValue) : Math.round(subtotalPaise * discountValue / 100));
  const limit = Number(coupon.maxRedemptions ?? coupon.usageLimit ?? coupon.maxUses ?? coupon.limit ?? 0) || null;
  const used = Number(coupon.redemptionCount ?? coupon.timesUsed ?? coupon.usageCount ?? 0);
  if (limit !== null && used >= limit) return { error: 'Coupon usage limit reached' };
  return { discountAmount: discountPaise / 100, discountValue, discountType: flat ? 'flat' : 'percentage', minimumSpend, expiry, limit, used };
}

module.exports = { evaluateCoupon, expiryDate };
