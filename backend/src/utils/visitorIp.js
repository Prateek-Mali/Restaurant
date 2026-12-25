const net = require('net');

// The visitor's own internet address, for the limits on logins, orders and bookings.
// On Render every request comes through Cloudflare, which writes the real address in this header itself.
// We trust it only when it is a real IP, so a junk or rotating header can't become a fresh key and slip past a limit.
// Without it (or if it is not a valid IP), fall back to the address Express worked out from the proxy.
const visitorIp = (req) => {
  const cf = process.env.RENDER && req.get('cf-connecting-ip');
  return home(cf && net.isIP(cf) ? cf : req.ip);
};

// One IPv6 connection owns a whole block (/64) and can change its address in it at any time, so the block is what counts.
function home(ip) {
  if (!net.isIPv6(ip) || ip.includes('.')) return ip; // IPv4, also written as ::ffff:1.2.3.4
  const [left, right] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const all = right ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${all.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':')}::/64`;
}

module.exports = { visitorIp };
