const IST = 5.5 * 3600 * 1000;
// Start of today in India (midnight IST), as a real Date.
function startOfIndianDay(now = new Date()) {
  const d = new Date(now.getTime() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST);
}

const rupees = (n) => `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN')}`;

// Two free ways to send. Google: MAIL_SCRIPT_URL, the address of the script in scripts/google-mail.gs, run by the
// Gmail that sends. Or Brevo: BREVO_API_KEY and MAIL_FROM (a sender email verified in Brevo). Google is used when both are set.
const FROM = 'Restaurant summary';
const mailReady = () => !!(process.env.MAIL_SCRIPT_URL || (process.env.BREVO_API_KEY && process.env.MAIL_FROM));

// The script always answers 200, so only its own { sent: true } counts. The address is a secret: never put it in a reason.
async function sendByGoogle(mail, from) {
  const url = process.env.MAIL_SCRIPT_URL.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return { sent: false, reason: 'MAIL_SCRIPT_URL must be the Web app URL, ending in /exec' };
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...mail, name: from }), signal: AbortSignal.timeout(45000) }).catch(() => null);
  if (!r) return { sent: false, unsure: true, reason: 'Google did not answer. Look in the inbox before you try again.' };
  const said = await r.json().catch(() => null);
  if (said?.sent === true) return { sent: true };
  return { sent: false, reason: said?.reason ? `Google said: ${String(said.reason).slice(0, 200)}` : 'Google did not accept it. In the script, Who has access must be Anyone.' };
}

// Reports with sales go only to the Owner email of My restaurant, never to a login email: that is often a made-up address, so somebody else's inbox.
const ownerMail = (restaurant) => (/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(restaurant?.ownerEmail || '') ? restaurant.ownerEmail : '');
const NO_OWNER = 'Fill in Owner email in Settings, My restaurant, and save it first.';

// The sender's name of a restaurant's reports. Its name is typed by the owner, so nothing that could break a mail header.
const reportsOf = (restaurant) => `${String(restaurant.name).replace(/[\r\n\t<>"]/g, ' ').trim().slice(0, 60)} reports`;

// files: [{ name, content }], content in base64. from: the sender's name.
async function sendMail(to, subject, html, files, from = FROM) {
  if (!mailReady()) return { sent: false, reason: 'Email is not set up on the server yet' };
  if (process.env.MAIL_SCRIPT_URL) return sendByGoogle({ to, subject, html, files }, from);
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { email: process.env.MAIL_FROM, name: from }, to: to.map((email) => ({ email })), subject, htmlContent: html, attachment: files }),
  });
  return r.ok ? { sent: true } : { sent: false, reason: `Email service said ${r.status}` };
}

module.exports = { sendMail, reportsOf, mailReady, ownerMail, NO_OWNER, startOfIndianDay, rupees };
