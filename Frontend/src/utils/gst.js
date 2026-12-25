// Menu prices include GST; half is CGST, half SGST, worked out on what the customer pays after discount.
// The rate is set by the admin and saved on every bill. Bills and orders from before that have none: they are 5%.
export const rateOf = (x) => x?.gstPercent ?? 5;
export const withoutGst = (amount, rate) => amount / (1 + rate / 100);
// Rounded to paise, so taxable + CGST + SGST adds up to the total exactly. The server does the same (utils/bills.js).
export const halfTaxOf = (payable, rate) => Math.round(((payable - withoutGst(payable, rate)) / 2) * 100) / 100;

// The tax lines of a bill: [[name, amount]], none at 0%.
export function taxLines(payable, rate) {
  if (!rate) return [];
  const half = halfTaxOf(payable, rate);
  return [['Taxable value (SAC 996331)', payable - 2 * half], [`CGST ${rate / 2}%`, half], [`SGST ${rate / 2}%`, half]];
}

// With a GST number but 0%, the restaurant is in the composition scheme: its bill has another name and must say why there is no GST.
export const billTitle = (gstin, rate) => (!gstin ? 'Bill' : rate ? 'Tax Invoice' : 'Bill of Supply');
export const taxNote = (gstin, rate) => (gstin && !rate ? 'Composition taxable person, not eligible to collect tax on supplies' : '');

// The choices in the restaurant's details.
export const GST_RATES = [['5', '5% (most restaurants)'], ['18', '18% (some hotel restaurants)'], ['0', '0% (composition scheme)']];
export const GST_HINT = 'Already inside your menu prices. Used only when GSTIN is filled. Ask your CA which one is yours.';
