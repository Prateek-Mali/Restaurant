// Counts tries per key (a visitor's address, an email). true = too many, refuse.
// ponytail: in memory, fine for one server; a restart starts fresh.
function limiter(max, ms) {
  const seen = new Map();
  const recent = (key) => (seen.get(key) || []).filter((t) => Date.now() - t < ms);
  return (key) => {
    if (seen.size > 10000) for (const k of seen.keys()) if (!recent(k).length) seen.delete(k); // keep memory small under a flood
    const tries = recent(key);
    if (tries.length >= max) return true;
    seen.set(key, [...tries, Date.now()]);
    return false;
  };
}
const MIN = 60 * 1000;

module.exports = { limiter, MIN };
