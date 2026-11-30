const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function formatRupees(value) {
  return value != null && Number.isFinite(Number(value)) ? rupees.format(Number(value)) : '—';
}
