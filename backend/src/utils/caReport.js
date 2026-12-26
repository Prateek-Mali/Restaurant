const Bill = require('../models/Bill');
const Expense = require('../models/Expense');
const { dayOfDate, zoneOf } = require('./businessDay');
const { paidByText, round } = require('./bills');
const { reportsOf, sendMail, ownerMail, NO_OWNER, rupees } = require('./dailySummary');
const { makeXlsx } = require('./xlsx');

// One month of raw data for the accountant (CA), as an Excel file to the owner: every bill, every dish on it, GST by rate,
// day totals and expenses. Only from the saved bills (models/Bill.js), so it agrees with the Day book and the GST record.
// No customer names or numbers. Cancelled bills are listed, but are in no total.
const monthName = (month) => new Date(`${month}-01`).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const nextMonth = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1)).toISOString().slice(0, 7);
const lastMonth = (now = new Date()) => new Date(Date.parse(`${dayOfDate(now).slice(0, 7)}-01`) - 1).toISOString().slice(0, 7);

const MONEY = { value: (b) => b.payable, taxable: (b) => b.taxable, cgst: (b) => b.cgst, sgst: (b) => b.sgst, discount: (b) => b.discount };
const add = (list) => Object.fromEntries([['bills', list.length], ...Object.entries(MONEY).map(([k, of]) => [k, round(list.reduce((s, b) => s + of(b), 0))])]);
const groups = (list, keyOf) => {
  const all = new Map();
  for (const b of list) {
    if (!all.has(keyOf(b))) all.set(keyOf(b), []);
    all.get(keyOf(b)).push(b);
  }
  return [...all].map(([key, bills]) => [key, add(bills)]);
};
const partsOf = (b) => (b.payMode === 'mixed' ? b.payments || [] : [{ mode: b.payMode || 'not recorded', amount: b.payable }]);

async function buildMonth(restaurant, month) {
  const endsAt = restaurant.dayEndsAt || 0;
  const at = (m) => new Date(`${m}-01T00:00:00${zoneOf(endsAt)}`);
  const range = { $gte: at(month), $lt: at(nextMonth(month)) };
  const its = { restaurant: restaurant._id };
  const [bills, late, expenses] = await Promise.all([
    Bill.find({ ...its, paidAt: range }).select('-guestPhone -orders -seller.logoUrl').sort({ paidAt: 1, billNo: 1 }).lean(),
    Bill.find({ ...its, paidAt: { $lt: range.$gte }, 'cancelled.at': range }).select('billNo paidAt payable cancelled').sort({ billNo: 1 }).lean(),
    Expense.find({ ...its, day: { $gte: `${month}-01`, $lte: `${month}-31` } }).sort({ day: 1 }).lean(),
  ]);
  const good = bills.filter((b) => !b.cancelled);
  const pay = {};
  for (const p of good.flatMap(partsOf)) pay[p.mode] = round((pay[p.mode] || 0) + p.amount);
  const day = (b) => dayOfDate(b.paidAt, endsAt);
  return {
    month, bills, late, expenses, day, pay: Object.entries(pay).sort((a, b) => b[1] - a[1]),
    total: add(good), cancelled: add(bills.filter((b) => b.cancelled)), spent: round(expenses.reduce((s, e) => s + e.amount, 0)),
    rates: groups(good, (b) => b.gstPercent ?? 5).sort((a, b) => a[0] - b[0]), days: groups(good, day),
  };
}

function monthXlsx(restaurant, m, title) {
  const bold = (...cells) => Object.assign(cells, { bold: true });
  const n = (v) => ({ v, count: true });
  const date = (day) => ({ day });
  const time = (d) => new Date(d).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
  const noOf = (b) => (b.billNo ? n(b.billNo) : 'No number');
  const numbers = m.bills.map((b) => b.billNo).filter(Boolean).sort((a, b) => a - b);
  const state = (b) => (b.cancelled ? 'CANCELLED' : 'Paid');
  const mode = (b, key) => (b.cancelled ? 0 : partsOf(b).filter((p) => (key ? p.mode === key : !['cash', 'upi', 'card'].includes(p.mode))).reduce((s, p) => s + p.amount, 0));
  return makeXlsx([
    { name: 'Summary', widths: [44, 24, 16, 14, 14, 16], rows: [
      [title],
      ['Restaurant', restaurant.name], ['Address', restaurant.address], ['GSTIN', restaurant.gstin || 'Not filled in'], ['FSSAI', restaurant.fssai],
      [],
      ['Bills', n(m.total.bills)],
      ['Bill numbers', numbers.length ? `${numbers[0]} to ${numbers.at(-1)}` : 'None'],
      ['Sales before discount', round(m.total.value + m.total.discount)], ['Discount', m.total.discount],
      ['Taxable value', m.total.taxable], ['CGST', m.total.cgst], ['SGST', m.total.sgst],
      bold('Total sales (with GST)', m.total.value),
      ['Expenses added in the app', m.spent],
      ['Cancelled bills (not in the totals)', n(m.cancelled.bills)], ['Cancelled amount', m.cancelled.value],
      [],
      bold('GST rate', 'Bills', 'Taxable value', 'CGST', 'SGST', 'Total with GST'),
      ...m.rates.map(([rate, t]) => [`${rate}%`, n(t.bills), t.taxable, t.cgst, t.sgst, t.value]),
      [],
      bold('Paid by', 'Amount'),
      ...m.pay.map(([k, v]) => [k.toUpperCase(), v]),
      ...(m.late.length ? [[], bold('Bills of earlier months cancelled in this month', 'Bill date', 'Amount'), ...m.late.map((b) => [`Bill ${b.billNo || 'without a number'}: ${b.cancelled.reason || ''}`, date(m.day(b)), b.payable])] : []),
    ] },
    { name: 'Bills', widths: [10, 12, 11, 12, 9, 14, 12, 14, 12, 12, 14, 12, 12, 12, 12, 24, 16, 36], rows: [
      ['Bill no', 'Date', 'Time', 'Status', 'GST %', 'Before discount', 'Discount', 'Taxable value', 'CGST', 'SGST', 'Total with GST', 'Cash', 'UPI', 'Card', 'Other', 'Paid by', 'GSTIN on bill', 'If cancelled, why'],
      ...m.bills.map((b) => [noOf(b), date(m.day(b)), time(b.paidAt), state(b), n(b.gstPercent ?? 5), b.totalAmount, b.discount, b.taxable, b.cgst, b.sgst, b.payable, mode(b, 'cash'), mode(b, 'upi'), mode(b, 'card'), mode(b), paidByText(b), b.seller?.gstin, b.cancelled?.reason]),
      bold('Total', '', '', 'Paid only', '', round(m.total.value + m.total.discount), m.total.discount, m.total.taxable, m.total.cgst, m.total.sgst, m.total.value),
    ] },
    { name: 'Dishes on bills', widths: [10, 12, 12, 42, 10, 12, 14], rows: [
      ['Bill no', 'Date', 'Status', 'Dish', 'Quantity', 'Price', 'Amount before discount'],
      ...m.bills.flatMap((b) => b.items.map((i) => [noOf(b), date(m.day(b)), state(b), i.name, n(i.quantity), i.price, i.price * i.quantity])),
    ] },
    { name: 'Day by day', widths: [12, 10, 16, 14, 14, 16], rows: [
      ['Date', 'Bills', 'Taxable value', 'CGST', 'SGST', 'Total with GST'],
      ...m.days.map(([d, t]) => [date(d), n(t.bills), t.taxable, t.cgst, t.sgst, t.value]),
      bold('Total', n(m.total.bills), m.total.taxable, m.total.cgst, m.total.sgst, m.total.value),
    ] },
    { name: 'Expenses', widths: [12, 22, 14, 40], rows: [['Date', 'What for', 'Amount', 'Note'], ...m.expenses.map((e) => [date(e.day), e.kind, e.amount, e.note]), bold('Total', '', m.spent)] },
  ]);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const noGstin = (restaurant) => (restaurant.gstin ? '' : '<div style="background:#FFF6E3;padding:10px 14px;margin-top:14px">No GSTIN is filled in, so new bills have no GST on them. If the restaurant has one, add it in Settings, My restaurant.</div>');

function monthHtml(restaurant, m, title) {
  const row = ([k, v]) => `<tr><td style="padding:6px 16px 6px 0">${esc(k)}</td><td style="padding:6px 0;text-align:right;white-space:nowrap">${esc(v)}</td></tr>`;
  const rows = [['Bills', m.total.bills], ['Total sales (with GST)', rupees(m.total.value)], ['Taxable value', rupees(m.total.taxable)], ['CGST', rupees(m.total.cgst)], ['SGST', rupees(m.total.sgst)], ['Discount', rupees(m.total.discount)], ['Cancelled bills', `${m.cancelled.bills} (${rupees(m.cancelled.value)})`], ['Expenses', rupees(m.spent)]];
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.45;color:#1B1A17;max-width:520px">
<h2 style="margin:0">${esc(restaurant.name)}: data for the CA</h2><div style="color:#66625A">${esc(title)}</div>
<table style="border-collapse:collapse;width:100%;margin-top:14px">${rows.map(row).join('')}</table>
${noGstin(restaurant)}
<p style="color:#66625A;margin-top:20px">The Excel file has every bill, every dish sold, GST by rate, day totals and expenses. Forward this email to your CA.</p></div>`;
}

async function caFile(restaurant, month, now = new Date()) {
  const m = await buildMonth(restaurant, month);
  const title = `${monthName(month)}${dayOfDate(now, restaurant.dayEndsAt || 0).slice(0, 7) === month ? ' (so far)' : ''}`;
  return { m, title, file: { name: `ca-data-${month}.xlsx`, content: monthXlsx(restaurant, m, title).toString('base64') } };
}

async function sendMonth(restaurant, month, now) {
  const to = ownerMail(restaurant);
  if (!to) return { sent: false, reason: NO_OWNER };
  const { m, title, file } = await caFile(restaurant, month, now);
  const sent = await sendMail([to], `${restaurant.name}: data for the CA, ${title}`, monthHtml(restaurant, m, title), [file], reportsOf(restaurant));
  return { ...sent, to };
}

module.exports = { lastMonth, monthName, noGstin, caFile, buildMonth, monthXlsx, monthHtml, sendMonth };
