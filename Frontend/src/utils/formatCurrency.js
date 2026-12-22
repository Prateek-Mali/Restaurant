// ₹1,25,491 (Indian grouping); paise only when there are any: ₹12.50.
export function formatCurrency(amount) {
  const n = Math.round(Number(amount || 0) * 100) / 100;
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}
