const net = require('net');

// The visitor's own internet address, for the limits on logins, orders and bookings.
// On Render every request comes through Cloudflare, which writes the real address in this header itself.
// We trust it only when it is a real IP, so a junk or rotating header can't become a fresh key and slip past a limit.
// Without it (or if it is not a valid IP), fall back to the address Express worked out from the proxy.
const visitorIp = (req) => {
  const cf = process.env.RENDER && req.get('cf-connecting-ip');
  return cf && net.isIP(cf) ? cf : req.ip;
};

module.exports = { visitorIp };
