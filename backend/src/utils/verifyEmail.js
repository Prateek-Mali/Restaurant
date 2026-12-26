const crypto = require('crypto');
const User = require('../models/User');
const { sendMail, mailReady } = require('./dailySummary');

// A login email counts only after the link sent to it was opened. Until then: a new login cannot sign in, a changed
// email is not used yet (the old one keeps working), and no reset link is ever sent. Logins older than this keep working.
const VALID = 24 * 3600 * 1000;
const AGAIN = 5 * 60 * 1000; // one email in 5 minutes, or anyone could flood that inbox
const NO_MAIL = 'Emails are not set up on the server, so a new login email cannot be checked. The email was not changed.';
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const site = () => (process.env.FRONTEND_URL || '').replace(/\/$/, '');
const mailBox = (name, text, link, button) =>
  `<p>Hi ${esc(name)},</p><p>${text}</p><p><a href="${link}" style="background:#1E6B41;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${button}</a></p><p>If this was not you, ignore this email. Nothing changes.</p>`;

// Sends the link to `email`: the one of this login, or the new one it should become. Gives { sent, reason }.
async function sendVerify(user, email = user.email) {
  if (!mailReady()) return { sent: false, reason: 'Email is not set up on the server yet' };
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  // In one step, so many taps at once send one email. Another address may be asked at once: the first was a typing mistake.
  const free = { _id: user._id, $or: [{ verifyUntil: { $exists: false } }, { verifyUntil: null }, { verifyUntil: { $lt: new Date(now + VALID - AGAIN) } }, { verifyEmail: { $ne: email } }] };
  const mine = await User.updateOne(free, { verifyHash: sha256(token), verifyUntil: new Date(now + VALID), verifyEmail: email });
  if (!mine.modifiedCount) return { sent: false, soon: true, reason: 'A link was just sent. Look in the inbox and in Spam, or try again in 5 minutes.' };
  const out = await sendMail([email], 'Confirm your login email', mailBox(user.name, 'Open this to use this email for your restaurant login. The link works for 24 hours.', `${site()}/reset-password?verify=${token}`, 'Confirm my email'), undefined, 'Restaurant login').catch((e) => ({ sent: false, reason: e.message }));
  if (!out.sent) {
    console.error('Verify email failed:', out.reason);
    if (!out.unsure) await User.updateOne({ _id: user._id, verifyHash: sha256(token) }, { $unset: { verifyUntil: 1, verifyHash: 1 } }); // may be asked again at once
  }
  return out;
}

// Can this login not be used yet? Only a new one whose email was never opened, never the super admin, and only while emails work.
const waitsForEmail = (user) => Boolean(user.mustVerify && !user.emailVerified && user.role !== 'superadmin' && mailReady());

module.exports = { sendVerify, waitsForEmail, sha256, mailBox, site, NO_MAIL };
