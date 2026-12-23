// The reply for a refused request.
const fail = (res, status, message) => res.status(status).json({ success: false, message });

module.exports = { fail };
