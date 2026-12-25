import Decimal from 'decimal.js';

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export function toDecimal(value) {
  if (value instanceof Decimal) return value;
  if (value === null || value === undefined || value === '') return new Decimal(0);
  const cleaned = typeof value === 'string' ? value.replace(/[^0-9.-]/g, '') : value;
  try {
    const d = new Decimal(cleaned);
    return d.isFinite() ? d : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

export function formatUSD(value) {
  return `$${toDecimal(value).toFixed(2)}`;
}

export function toMoneyString(value) {
  return toDecimal(value).toFixed(2);
}

export function computeLineTotal(unitPrice, quantity) {
  const qty = Math.max(0, Math.floor(Number(quantity) || 0));
  return toDecimal(unitPrice).times(qty);
}

export function computeOrderTotals(items = []) {
  let subtotal = new Decimal(0);
  let totalImages = 0;

  const computedItems = items.map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unit = toDecimal(item.unitPrice);
    const lineTotal = unit.times(qty);
    subtotal = subtotal.plus(lineTotal);
    totalImages += qty;

    return {
      ...item,
      quantity: qty,
      unitPrice: unit.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    };
  });

  return {
    items: computedItems,
    totalImages,
    subtotal: subtotal.toFixed(2),
    estimatedTotal: subtotal.toFixed(2),
  };
}
