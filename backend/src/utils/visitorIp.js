// The visitor's own internet address, for the limits on logins and bookings.
// On Render every request comes through Cloudflare, which writes the real address in this header itself
// (a visitor can't fake it). Without it, all visitors could look like one address and block each other.
const visitorIp = (req) => (process.env.RENDER && req.get('cf-connecting-ip')) || req.ip;

module.exports = { visitorIp };
