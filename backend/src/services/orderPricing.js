const RATE_PERCENT = 18;
const toPaise = value => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.round((numeric + Number.EPSILON * Math.max(1, numeric)) * 100) : 0;
};

function resolveServerPrice(product, variantMatch, now = Date.now()) {
  const base = toPaise(product.price);
  const variantPrice = toPaise(variantMatch?.variant?.price);
  if (variantPrice) return variantPrice / 100;
  const deal = toPaise(product.dealPrice);
  if (!variantMatch && product.variants?.length) return base / 100 || null;
  const expiry = product.dealEndsAt;
  const expires = expiry?.toMillis?.() ?? (Number.isFinite(expiry?.seconds) ? expiry.seconds * 1000 : expiry ? Date.parse(expiry) : Infinity);
  return (product.isOnDeal === true && expires >= now && deal > 0 && deal < base ? deal : base) / 100 || null;
}

const computeSubtotal = items => items.reduce((sum, item) => sum + toPaise(item.serverPrice) * item.qty, 0) / 100;

function computeServerTotals(items, coupon) {
  const subtotal = toPaise(computeSubtotal(items));
  const discount = Math.min(subtotal, toPaise(coupon?.discountAmount));
  const net = subtotal - discount;
  const tax = Math.round(net * RATE_PERCENT / 100);
  return { subtotal: subtotal / 100, discountAmount: discount / 100, discountedSubtotal: net / 100,
    tax: tax / 100, grandTotal: (net + tax) / 100, amountPaise: net + tax };
}

module.exports = { toPaise, resolveServerPrice, computeSubtotal, computeServerTotals };
