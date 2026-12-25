const QRCode = require('qrcode');

// The UPI payment link of a restaurant with the amount filled in, and its QR code.
// Customers scan the QR. Opening the link straight from a web page is refused by UPI apps for a personal
// UPI ID ("bank limit" even for ₹1), so no screen has a button for it.
async function upiPay(restaurant, amount, note) {
  const link = `upi://pay?pa=${restaurant.upiId}&pn=${encodeURIComponent(restaurant.name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  return { upiId: restaurant.upiId, link, qr: await QRCode.toDataURL(link, { margin: 2, width: 480 }) };
}

module.exports = { upiPay };
