// Runs the real app on a local test database. Never on the live one: backend/.env is not read here.
// Needs a local MongoDB started with --replSet:  TEST_MONGO_URI=mongodb://127.0.0.1:27017/tmc_autotest?replicaSet=rs0 npm test
const uri = process.env.TEST_MONGO_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(uri)) {
  console.error('Set TEST_MONGO_URI to a database on this computer with "test" in its name.');
  process.exit(1);
}
Object.assign(process.env, { MONGO_URI: uri, JWT_SECRET: 'local-test-only', FRONTEND_URL: 'http://127.0.0.1', MAIL_SCRIPT_URL: '', BREVO_API_KEY: '', FAST2SMS_KEY: '', CRON_SECRET: '', RENDER_EXTERNAL_URL: '' });

const http = require('http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { initSocket } = require('../src/config/socket');
const Restaurant = require('../src/models/Restaurant');
const User = require('../src/models/User');
const Table = require('../src/models/Table');
const MenuItem = require('../src/models/MenuItem');

const server = http.createServer(app);
let base;

async function start() {
  await mongoose.connect(uri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  initSocket(server);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}/api`;
}
async function stop() {
  server.closeAllConnections();
  server.close();
  await mongoose.disconnect();
  setTimeout(() => process.exit(), 200).unref();
}

// A request as one login (or as a guest when there is none). Gives { status, ...reply }.
async function call(user, method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user && { Authorization: `Bearer ${user.token}` }), ...headers }, ...(body && { body: JSON.stringify(body) }) });
  return { ...(await res.json().catch(() => ({}))), status: res.status };
}
call.base = () => base;

// A new restaurant with one login per role, two tables and a dish of ₹100.
async function makeRestaurant(name) {
  const key = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
  const restaurant = await Restaurant.create({ name });
  const its = { restaurant: restaurant._id, id: String(restaurant._id) };
  for (const role of User.STAFF_ROLES) {
    const user = await User.create({ name: `${name} ${role}`, email: `${role}.${key}@t.test`, password: `pw-${key}`, role, restaurant: restaurant._id });
    its[role] = { id: String(user._id), email: user.email, password: `pw-${key}`, token: jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' }) };
  }
  its.tables = [];
  for (const n of [1, 2]) its.tables.push(await Table.create({ restaurant: restaurant._id, tableNumber: n, tableId: `${key}-${n}`, qrCodeUrl: 'x' }));
  its.dish = await MenuItem.create({ restaurant: restaurant._id, name: 'Test Dish', price: 100, isVeg: true, section: 'beverages', group: 'cold', isAvailable: true });
  return its;
}

module.exports = { start, stop, call, makeRestaurant };
