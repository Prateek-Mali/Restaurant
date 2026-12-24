import { formatCurrency } from './formatCurrency';

// Everything about UPI and ways to pay, in one place. To change or fix UPI, start here.
//
// How UPI works in this app (free, no payment company in between):
// 1. The admin saves the restaurant's UPI ID in "My restaurant" (pages/admin/Details.jsx).
//    The server checks its shape in backend/src/models/Restaurant.js (upiId).
// 2. The customer's bill (pages/customer/Bill.jsx) gets the UPI ID from the server
//    (backend/src/controllers/tableController.js) and shows "Pay with UPI", made by upiLink below.
// 3. The phone opens GPay, PhonePe or Paytm with the amount filled in. The money goes straight to the restaurant.
// 4. No app tells us that the money came. Staff check it and mark the bill paid (pages/chef/Payments.jsx).
//    The server checks and saves it in backend/src/utils/bills.js (readPayment, saveBill).
//
// If something is wrong:
// - No "Pay with UPI" button: the UPI ID is empty in "My restaurant".
// - Money goes to the wrong person: the UPI ID in "My restaurant" is wrong.
// - The button does nothing: the device has no UPI app (a laptop, for example).
// - Wrong amount or name in the UPI app: look at upiLink below.

// The link that opens the customer's UPI app. pa = who gets the money, pn = name shown, am = amount, tn = note.
export const upiLink = ({ upiId, name, amount, tableNumber }) =>
  `upi://pay?pa=${upiId}&pn=${encodeURIComponent(name || 'Restaurant')}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table ${tableNumber} bill`)}`;

// The ways to pay that staff can pick. The server has the same list: PAY_MODES in backend/src/utils/bills.js.
export const PAID_MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']]; // money in hand now
export const PAY_MODES = [...PAID_MODES, ['udhaar', 'Udhaar']]; // Udhaar: pays later, needs a customer (UdhaarPicker)

// How much of a bill is paid later.
export const udhaarPart = ({ payMode, payments }, payable) => (payments ? payments.filter((p) => p.mode === 'udhaar').reduce((sum, p) => sum + p.amount, 0) : payMode === 'udhaar' ? payable : 0);

const NAMES = { ...Object.fromEntries(PAY_MODES), online: 'Online' }; // online: only on old orders
// How a bill was paid, as text: "UPI", or "Cash ₹50 + UPI ₹50" when paid in parts.
export const paidLabel = ({ payMode }) => (payMode === 'udhaar' ? 'To pay later' : 'Paid by');
export const paidByText = ({ payMode, payments }) => (payments?.length ? payments.map((p) => `${NAMES[p.mode]} ${formatCurrency(p.amount)}`).join(' + ') : payMode === 'mixed' ? 'In parts' : NAMES[payMode] || payMode || '');
