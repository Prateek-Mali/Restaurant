const crypto = require('crypto');
const QRCode = require('qrcode');

// How a customer pays a restaurant by UPI, with the amount filled in: a QR code to scan and, only for a business
// UPI ID, a link that opens the UPI app. For a personal ID the apps refuse such a link from a web page
// ("bank limit" even for ₹1), so it is not sent out. tr = the payment reference that UPI asks for from a business.
async function upiPay(restaurant, amount, note) {
  const pay = `upi://pay?pa=${restaurant.upiId}&pn=${encodeURIComponent(restaurant.name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
  return {
    upiId: restaurant.upiId,
    link: restaurant.upiKind === 'business' ? `${pay}&tr=${crypto.randomBytes(10).toString('hex')}` : undefined,
    qr: await QRCode.toDataURL(pay, { margin: 2, width: 480 }),
  };
}

module.exports = { upiPay };
