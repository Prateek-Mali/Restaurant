require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { initSocket } = require('./src/config/socket');
const { keepAwake } = require('./src/utils/keepAwake');
const { startWeekly } = require('./src/utils/weeklyReport');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSocket(server);

// Open the port before touching the database. If the DB is unreachable, a host
// like Render still sees a live service and /api/health can report *why* —
// otherwise the whole app looks like a silent timeout with no way to diagnose it.
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  keepAwake();
  startWeekly();
});

connectDB();

// Crashes outside a request (a failed background promise, a socket handler) never
// reach the Express error handler. Record them too, so the super admin's Errors
// page shows them instead of the server just restarting silently.
const { recordError } = require('./src/middleware/errorHandler');
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
  recordError({ source: 'process', message: String(reason?.message || reason), stack: reason?.stack });
});

// A deploy or restart asks the server to stop: take no new visitors and give running requests 5 seconds,
// so a payment is not cut in the middle (the database would hold the next bills back for up to a minute).
process.on('SIGTERM', () => {
  server.close();
  setTimeout(() => process.exit(0), 5000);
});
