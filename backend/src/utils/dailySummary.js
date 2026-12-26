const Order = require('../models/Order');
const Ingredient = require('../models/Ingredient');
const Restaurant = require('../models/Restaurant');
const { soldIn } = require('./dateFilter');

const IST = 5.5 * 3600 * 1000;
// Start of today in India (midnight IST), as a real Date.
function startOfIndianDay(now = new Date()) {
  const d = new Date(now.getTime() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST);
}

const rupees = (n) => `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN')}`;

// Today's numbers for one restaurant: sales, how they were paid, cancels, top dishes, low stock.
async function buildDailySummary(restaurantId, now = new Date()) {
  const late = ((await Restaurant.findById(restaurantId).select('dayEndsAt'))?.dayEndsAt || 0) * 3600 * 1000; // open past midnight
  const start = new Date(startOfIndianDay(new Date(now - late)).getTime() + late);
  const orders = await Order.find({ restaurant: restaurantId, ...soldIn({ $gte: start, $lte: now }) }).lean();
  const paid = orders.filter((o) => o.status === 'paid');
  const unpaid = orders.filter((o) => !['paid', 'cancelled'].includes(o.status));
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const amt = (o) => o.totalAmount - (o.discount || 0);

  const pay = {};
  paid.forEach((o) => {
    const parts = o.payMode === 'mixed' ? o.payments || [] : [{ mode: o.payMode || 'not recorded', amount: amt(o) }];
    parts.forEach((p) => (pay[p.mode] = (pay[p.mode] || 0) + p.amount));
  });
  const dishes = {};
  paid.forEach((o) => o.items.forEach((i) => (dishes[i.name] = (dishes[i.name] || 0) + i.quantity)));
  const low = await Ingredient.find({ restaurant: restaurantId, $expr: { $lte: ['$stock', '$alertAt'] }, alertAt: { $gt: 0 } }).select('name stock unit').lean();

  const sales = paid.reduce((s, o) => s + amt(o), 0);
  return {
    date: new Date(start.getTime() + IST).toISOString().slice(0, 10),
    orders: paid.length,
    bills: new Set(paid.filter((o) => o.billNo).map((o) => o.billNo)).size,
    sales,
    discounts: paid.reduce((s, o) => s + (o.discount || 0), 0),
    gst: paid.reduce((s, o) => s + amt(o) - amt(o) / (1 + (o.gstPercent ?? 5) / 100), 0),
    unpaid: unpaid.reduce((s, o) => s + amt(o), 0),
    pay,
    cancelled: { count: cancelled.length, amount: cancelled.reduce((s, o) => s + o.totalAmount, 0) },
    topDishes: Object.entries(dishes).sort((a, b) => b[1] - a[1]).slice(0, 5),
    lowStock: low.map((i) => `${i.name} (${i.stock} ${i.unit})`),
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function summaryHtml(name, s) {
  const row = (k, v) => `<tr><td style="padding:4px 12px 4px 0;color:#555">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`;
  const payRows = Object.entries(s.pay).map(([k, v]) => row(`  ${k.toUpperCase()}`, rupees(v))).join('');
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">
<h2 style="margin:0 0 4px">${esc(name)}: today's summary</h2><div style="color:#777;margin-bottom:12px">${esc(s.date)}</div>
<table>${row('Sales (after discounts, incl. GST)', rupees(s.sales))}${row('Orders', s.orders)}${row('Bills', s.bills)}${row('Discounts given', rupees(s.discounts))}${row('GST inside sales', rupees(s.gst))}${row('Not paid yet', rupees(s.unpaid))}
${row('Paid by', '')}${payRows || row('  —', '')}
${row('Cancelled orders', `${s.cancelled.count} (${rupees(s.cancelled.amount)})`)}</table>
<h3 style="margin:16px 0 4px">Top dishes</h3>${s.topDishes.map(([n, q]) => `${q} × ${esc(n)}`).join('<br>') || '—'}
<h3 style="margin:16px 0 4px">Low stock</h3>${s.lowStock.map(esc).join('<br>') || 'Nothing low'}
</div>`;
}

// Two free ways to send. Google: MAIL_SCRIPT_URL, the address of the script in scripts/google-mail.gs, run by the
// Gmail that sends. Or Brevo: BREVO_API_KEY and MAIL_FROM (a sender email verified in Brevo). Google is used when both are set.
const FROM = 'Restaurant summary';
const mailReady = () => !!(process.env.MAIL_SCRIPT_URL || (process.env.BREVO_API_KEY && process.env.MAIL_FROM));

// The script always answers 200, so only its own { sent: true } counts. The address is a secret: never put it in a reason.
async function sendByGoogle(mail) {
  const url = process.env.MAIL_SCRIPT_URL.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return { sent: false, reason: 'MAIL_SCRIPT_URL must be the Web app URL, ending in /exec' };
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...mail, name: FROM }), signal: AbortSignal.timeout(45000) }).catch(() => null);
  if (!r) return { sent: false, reason: 'Google did not answer. Look in the inbox before you try again.' };
  const said = await r.json().catch(() => null);
  if (said?.sent === true) return { sent: true };
  return { sent: false, reason: said?.reason ? `Google said: ${String(said.reason).slice(0, 200)}` : 'Google did not accept it. In the script, Who has access must be Anyone.' };
}

// Reports with sales go only to the Owner email of My restaurant, never to a login email: that is often a made-up address, so somebody else's inbox.
const ownerMail = (restaurant) => (/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(restaurant?.ownerEmail || '') ? restaurant.ownerEmail : '');
const NO_OWNER = 'Fill in Owner email in Settings, My restaurant, and save it first.';

// files: [{ name, content }], content in base64.
async function sendMail(to, subject, html, files) {
  if (!mailReady()) return { sent: false, reason: 'Email is not set up on the server yet' };
  if (process.env.MAIL_SCRIPT_URL) return sendByGoogle({ to, subject, html, files });
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { email: process.env.MAIL_FROM, name: FROM }, to: to.map((email) => ({ email })), subject, htmlContent: html, attachment: files }),
  });
  return r.ok ? { sent: true } : { sent: false, reason: `Email service said ${r.status}` };
}

module.exports = { buildDailySummary, summaryHtml, sendMail, mailReady, ownerMail, NO_OWNER, startOfIndianDay, rupees };
