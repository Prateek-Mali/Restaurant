const ErrorLog = require('../models/ErrorLog');

function notFound(req, res, next) {
  res.status(404);
  next(new Error(`Route not found: ${req.originalUrl}`));
}

// Saves an error for the super admin's Errors page. Never throws: a failing
// error log must not turn into a second error.
function recordError(fields) {
  ErrorLog.create(fields).catch((e) => console.error('Could not save error log:', e.message));
}

function errorHandler(err, req, res, next) {
  console.error(err);

  // A rejected menu category (or any schema rule) is the caller's mistake, not a
  // server fault — report it as a 400 with the specific reason, so the admin form
  // can show "subgroup for mains/veg must be one of…" instead of a blank 500.
  if (err.name === 'ValidationError' && err.errors) {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join('; ');
    return res.status(400).json({ success: false, message });
  }

  // A malformed id in the URL is a bad request, not a server crash.
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid ${err.path}` });
  }

  const statusCode = err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);

  if (statusCode >= 500) {
    recordError({
      source: 'api',
      restaurant: req.restaurantId || null,
      user: req.user?._id || null,
      method: req.method,
      path: req.originalUrl,
      statusCode,
      message: err.message,
      stack: err.stack,
    });
  }

  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error',
    code: err.code,
  });
}

module.exports = { notFound, errorHandler, recordError };
