import { formatCurrency } from './formatCurrency';

// Everything about UPI and ways to pay, in one place. To change or fix UPI, start here.
//
// How UPI works in this app (free, no payment company in between):
// 1. The admin saves the restaurant's UPI ID in "My restaurant" (pages/admin/Details.jsx).
//    The server checks its shape in backend/src/models/Restaurant.js (upiId).
// 2. The customer's bill (pages/customer/Bill.jsx) and the pickup page (Collect.jsx) show a QR code with the amount
//    filled in and the UPI ID to copy (components/customer/PayByUpi.jsx). The server makes the QR: backend/src/utils/upi.js.
// 3. The customer scans it, or picks it from the gallery, in GPay, PhonePe or Paytm. The money goes straight to the restaurant.
// 4. No app tells us that the money came. Staff check it and mark the bill paid (pages/chef/Payments.jsx).
//    The server checks and saves it in backend/src/utils/bills.js (readPayment, saveBill).
//
// If something is wrong:
// - No "Pay by UPI" on the bill: the UPI ID is empty in "My restaurant".
// - Money goes to the wrong person: the UPI ID in "My restaurant" is wrong.
// - "Bank limit" for a small amount: the app was opened by a link from a web page. Scan the QR or pay to the UPI ID instead.
// - Wrong amount or name in the UPI app: look at backend/src/utils/upi.js.

// The ways to pay that staff can pick. The server has the same list: PAY_MODES in backend/src/utils/bills.js.
export const PAY_MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']];

const NAMES = { ...Object.fromEntries(PAY_MODES), online: 'Online' }; // online: only on old orders
// How a bill was paid, as text: "UPI", or "Cash ₹50 + UPI ₹50" when paid in parts.
export const paidByText = ({ payMode, payments }) => (payments?.length ? payments.map((p) => `${NAMES[p.mode]} ${formatCurrency(p.amount)}`).join(' + ') : payMode === 'mixed' ? 'In parts' : NAMES[payMode] || payMode || '');
