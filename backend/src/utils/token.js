const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// The login token. It works for 12 hours; while someone uses the app a new one comes along with the replies
// (X-New-Token, see protect), until 7 days after the password was typed. So a copied old token soon stops working.
const LIFE = 12 * 3600;
const MOST = 7 * 24 * 3600;
const RENEW_AFTER = 3600;
const now = () => Math.floor(Date.now() / 1000);

// session: { sid, first } of the sign-in it goes on from; left out = a new sign-in. sid is what Sign out ends.
function signToken(user, { sid = crypto.randomBytes(9).toString('hex'), first = now() } = {}) {
  const expiresIn = Math.max(1, Math.min(LIFE, first + MOST - now()));
  return jwt.sign({ id: user._id, role: user.role, sid, first, ...(user.outlets?.length ? { outlet: String(user.restaurant) } : {}) }, process.env.JWT_SECRET, { expiresIn });
}

// Tokens made before this had no sid: the second they were made stands for it.
const sessionOf = ({ sid, first, iat }) => ({ sid: sid || String(iat), first: first || iat, iat });

// A fresh token when this one is over an hour old, else undefined.
const renewed = (user, session) => (session && now() - session.iat > RENEW_AFTER && session.first + MOST > now() ? signToken(user, session) : undefined);

module.exports = { signToken, sessionOf, renewed };
