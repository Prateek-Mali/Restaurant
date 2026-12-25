import { formatCurrency } from './formatCurrency';
import { billTitle, rateOf, taxLines, taxNote } from './gst';
import { paidByText } from './payment';

// Free: a normal wa.me link that opens WhatsApp with the text ready to send, no API.
// 10 digits are taken as an Indian number; +91, 0 and spaces in front are fine.
export const waNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  return digits.length === 10 ? `91${digits}` : digits;
};
export const waUrl = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
// An Indian mobile number, or a number of another country written with +.
export const isMobile = (phone) => /^91[6-9]\d{9}$/.test(waNumber(phone)) || (/^\s*\+(?!91)/.test(phone) && /^\d{8,15}$/.test(waNumber(phone)));

// When the guest came: the time of the first order.
export function cameAt({ orderedAt, date, area }) {
  if (!orderedAt || area === 'Order to collect') return ''; // ordered on the website
  const sameDay = new Date(orderedAt).toDateString() === new Date(date).toDateString();
  return new Date(orderedAt).toLocaleString([], sameDay ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' });
}

// The printed bill (BillPrint) as a WhatsApp message.
export function billText(bill) {
  const r = bill.restaurant || {};
  const rate = rateOf(bill);
  return [
    `*${r.name}*`,
    r.address,
    r.gstin && `GSTIN: ${r.gstin}`,
    r.fssai && `FSSAI: ${r.fssai}`,
    '',
    `${billTitle(r.gstin, rate)}${bill.billNo ? ` No. ${bill.billNo}` : ''}`,
    `${bill.tableNumber === undefined ? '' : `Table ${bill.tableNumber}${bill.area ? `, ${bill.area}` : ''}, `}${new Date(bill.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`,
    cameAt(bill) && `Came: ${cameAt(bill)}`,
    bill.guestPhone && `Mobile: ${bill.guestPhone}`,
    '',
    ...bill.items.map((i) => `${i.quantity} × ${i.name}: ${formatCurrency(i.price * i.quantity)}`),
    '',
    ...(bill.discount > 0 ? [`Subtotal: ${formatCurrency(bill.totalAmount)}`, `Discount: −${formatCurrency(bill.discount)}`] : []),
    ...taxLines(bill.payable, rate).map(([name, amount]) => `${name}: ${formatCurrency(amount)}`),
    `*Total${rate ? ' (incl. GST)' : ''}: ${formatCurrency(bill.payable)}*`,
    taxNote(r.gstin, rate) || undefined,
    bill.payMode && `Paid by ${paidByText(bill)}`,
    '',
    'Thank you, visit again!',
  ].filter((l) => l || l === '').join('\n');
}
