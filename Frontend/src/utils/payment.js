import { formatCurrency } from './formatCurrency';

// Everything about UPI and ways to pay, in one place. To change or fix UPI, start here.
//
// How UPI works in this app (free, no payment company in between):
// 1. The admin saves the restaurant's UPI ID in "My restaurant" (pages/admin/Details.jsx).
//    The server checks its shape in backend/src/models/Restaurant.js (upiId).
// 2. The customer's bill (pages/customer/Bill.jsx) and the pickup page (Collect.jsx) show a QR code with the amount
//    filled in and the UPI ID to copy (components/customer/PayByUpi.jsx). A business UPI ID also gets a button that opens the UPI app. The server makes the QR: backend/src/utils/upi.js.
// 3. The customer scans it, or picks it from the gallery, in GPay, PhonePe or Paytm. The money goes straight to the restaurant.
// 4. No app tells us that the money came. Staff check it and mark the bill paid (pages/chef/Payments.jsx).
//    The server checks and saves it in backend/src/utils/bills.js (readPayment, saveBill).
//
// If something is wrong:
// - No "Pay by UPI" on the bill: the UPI ID is empty in "My restaurant".
// - Money goes to the wrong person: the UPI ID in "My restaurant" is wrong.
// - "Bank limit" for a small amount after the button: the UPI ID is a personal one. Set "UPI ID type" to Personal in "My restaurant".
// - Wrong amount or name in the UPI app: look at backend/src/utils/upi.js.

// The ways to pay that staff can pick. The server has the same list: PAY_MODES in backend/src/utils/bills.js.
export const PAY_MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']];

// A discount as typed: { type: 'amount' | 'percent', value }. Only from 0 to the whole bill; the server checks the same.
export const discountProblem = ({ type, value }, total) => {
  const v = Number(value) || 0;
  if (type === 'percent') return v < 0 || v > 100 ? 'The discount can be 0 to 100%.' : '';
  return v < 0 || v > total ? `The discount can be ₹0 to ${formatCurrency(total)}.` : '';
};
export const discountOff = ({ type, value }, total) => {
  const v = Number(value) || 0;
  return Math.max(0, Math.min(total, Math.round((type === 'percent' ? (total * v) / 100 : v) * 100) / 100));
};

const NAMES = { ...Object.fromEntries(PAY_MODES), online: 'Online' }; // online: only on old orders
// How a bill was paid, as text: "UPI", or "Cash ₹50 + UPI ₹50" when paid in parts.
export const paidByText = ({ payMode, payments }) => (payments?.length ? payments.map((p) => `${NAMES[p.mode]} ${formatCurrency(p.amount)}`).join(' + ') : payMode === 'mixed' ? 'In parts' : NAMES[payMode] || payMode || '');

// "UPI ID type" in the restaurant's details.
export const UPI_KINDS = [['', 'Personal'], ['business', 'Business']];
export const UPI_KIND_HINT = 'Business also shows a button that opens the UPI app. Pick it only for an ID from a business account, like PhonePe Business: with a personal ID the apps refuse it.';
