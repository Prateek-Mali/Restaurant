// '+91 98765 43210' or '098765 43210' → '9876543210'. Not a text: ''.
const tenDigits = (v) => (typeof v === 'string' ? v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '') : '');
const isMobile = (p) => /^[6-9]\d{9}$/.test(p);

module.exports = { tenDigits, isMobile };
