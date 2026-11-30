export function displayUnitPrice(product, variant, now = Date.now()) {
  const money = value => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.round((number + Number.EPSILON * Math.max(1, number)) * 100) / 100 : 0;
  };
  const base = money(product.price);
  const variantPrice = money(variant?.price);
  if (variantPrice > 0) return variantPrice;
  if (!variant && product.variants?.length) return base;
  const deal = money(product.dealPrice);
  const expiry = product.dealEndsAt;
  const expires = expiry?.toMillis?.() ?? (Number.isFinite(expiry?.seconds) ? expiry.seconds * 1000 : expiry ? Date.parse(expiry) : Infinity);
  return product.isOnDeal === true && expires >= now && deal > 0 && deal < base ? deal : base;
}

export function readStoredAmounts(order) {
  const amount = (...values) => {
    for (const value of values) {
      if (value == null || String(value).trim() === '') continue;
      const number = Number(value);
      if (Number.isFinite(number) && number >= 0) return number;
    }
    return null;
  };
  return {
    subtotal: amount(order.subtotal),
    discount: amount(order.discountAmount, order.coupon?.discountAmount),
    tax: amount(order.taxAmount),
    total: amount(order.totalAmount, order.totalPrice),
  };
}
