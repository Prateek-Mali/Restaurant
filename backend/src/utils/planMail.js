const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const { dayOfDate } = require('./businessDay');
const { sendMail, mailReady, ownerMail } = require('./dailySummary');
const { sendOnce } = require('./sendOnce');

// Emails about the plan to the owner (Owner email of My restaurant): before it ends, on the last day, when it is over, and when it is renewed.
// There is no switch: a restaurant that stops working without a word is worse than one email too many. No end date = no emails.
const DAY = 86400000;
const nice = (day) => new Date(day).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const lastDay = (r) => r.paidUntil.toISOString().slice(0, 10); // the plan works until the end of this day

function planHtml(r, title, text, settings) {
  const contact = [settings.supportPhone && `call or WhatsApp ${settings.supportPhone}`, settings.supportEmail && `write to ${settings.supportEmail}`].filter(Boolean).join(', or ') || 'reply to this email';
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B1A17;max-width:520px">
<h2 style="margin:0">${esc(title)}</h2><div style="color:#66625A">${esc(r.name)}${r.plan ? `, ${esc(r.plan)} plan` : ''}</div>
${text.map((t) => `<p style="margin:14px 0 0">${esc(t)}</p>`).join('')}
<p style="margin:14px 0 0">For help, ${esc(contact)}.</p></div>`;
}

// Which email is due: one of the days before the end (remindDays of the super admin, 3, 1, 0), or 'over' in the 3 days after it.
function stageOf(left, remindDays) {
  if (left < 0) return left >= -3 ? 'over' : null;
  const due = [remindDays, 3, 1, 0].filter((n) => n <= remindDays && left <= n);
  return due.length ? Math.min(...due) : null;
}

async function sendPlan(r, left, settings) {
  const end = nice(lastDay(r));
  const when = left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
  const [title, text] = left < 0
    ? [`Your plan ended on ${end}`, ['Staff can’t log in and guests can’t order from the QR code until the plan is renewed.', 'Nothing is deleted: your menu, bills and reports are safe and come back as soon as you renew.']]
    : [`Your plan ends ${when}`, [`It works until the end of ${end}. Renew before that, and the new time is added after it, so you lose no days.`, 'If it is not renewed, staff can’t log in and guests can’t order from the QR code. Nothing is deleted.']];
  return sendMail([ownerMail(r)], `${r.name}: ${title.charAt(0).toLowerCase()}${title.slice(1)}`, planHtml(r, title, text, settings));
}

// Between 8 in the morning and 9 at night, India time. Each stage goes out once for each end date.
async function sendDuePlans(now = new Date()) {
  const hour = new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCHours();
  if (hour < 8 || hour >= 21 || !mailReady()) return;
  const settings = await Settings.load();
  for (const r of await Restaurant.find({ status: 'active', paidUntil: { $ne: null } })) {
    const left = Math.round((Date.parse(lastDay(r)) - Date.parse(dayOfDate(now))) / DAY);
    const stage = stageOf(left, settings.remindDays);
    if (stage === null || !ownerMail(r)) continue;
    await sendOnce(r, 'planMailed', `${lastDay(r)} ${stage}`, () => sendPlan(r, left, settings));
  }
}

async function sendRenewed(r) {
  if (!ownerMail(r) || !mailReady()) return { sent: false };
  const title = 'Your plan is renewed';
  return sendMail([ownerMail(r)], `${r.name}: your plan is renewed`, planHtml(r, title, [`Thank you. It now works until the end of ${nice(lastDay(r))}.`], await Settings.load()));
}

module.exports = { stageOf, sendDuePlans, sendRenewed };
