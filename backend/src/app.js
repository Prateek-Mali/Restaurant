require('express-async-errors');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const menuRoutes = require('./routes/menuRoutes');
const ingredientRoutes = require('./routes/ingredientRoutes');
const tableRoutes = require('./routes/tableRoutes');
const orderRoutes = require('./routes/orderRoutes');
const billRoutes = require('./routes/billRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const superRoutes = require('./routes/superRoutes');
const reportRoutes = require('./routes/reportRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const photoRoutes = require('./routes/photoRoutes');
const restaurantRoutes = require('./routes/restaurantRoutes');
const { visitorIp } = require('./utils/visitorIp');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', 1); // the limits use utils/visitorIp.js
app.set('query parser', 'simple'); // only plain text from the address: ?section[$ne]=x must never become a database command

// Reflects whatever origin the request came from. Safe here since auth uses a
// Bearer token in headers, not cookies — there's no session to leak cross-origin.
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff'); // don't let the browser guess a type and run a reply as a script
  res.set('X-Frame-Options', 'SAMEORIGIN'); // can't be put in an <iframe> on another site (clickjacking)
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin'); // never leak a table's secret link to another site
  res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'); // always https
  res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'"); // a reply is data, never a page
  if (req.headers.authorization) res.set('Cache-Control', 'no-store'); // bills and phone numbers are not kept by a shared computer
  next();
});
app.use(cors({ origin: true, exposedHeaders: ['X-New-Token'] })); // the renewed login (utils/token.js)
app.use(express.json());

const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

app.get('/api/health', (req, res) => {
  const dbState = DB_STATES[mongoose.connection.readyState] || 'unknown';
  // you: the address the limits count for you, to check that visitors are told apart
  res.json({ success: true, message: 'OK', you: visitorIp(req), database: dbState, version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) }); // version: which code Render is running
});

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/ingredients', ingredientRoutes);
app.use('/api/tables', tableRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/customers', require('./routes/customerRoutes'));
app.use('/api/payments', paymentRoutes);
app.use('/api/super', superRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/collect', require('./routes/collectRoutes'));
app.use('/api/shifts', require('./routes/shiftRoutes'));
app.use('/api/waiting', require('./routes/waitingRoutes'));
app.use('/api/photos', photoRoutes);
app.use('/api/restaurant', restaurantRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
