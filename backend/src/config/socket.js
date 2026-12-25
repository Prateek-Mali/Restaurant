const { Server } = require('socket.io');

let io = null;

// Each restaurant's kitchen screens share one room, so an order only ever rings
// in the kitchen of the restaurant it was placed at.
function kitchenRoom(restaurantId) {
  return `kitchen:${restaurantId}`;
}

// Computers with the bill printer (the switch on the Printer page). Never a waiter's phone.
const printerRoom = (restaurantId) => `printer:${restaurantId}`;

function initSocket(server) {
  // Required lazily: the auth middleware pulls in models, which must not load
  // before this module is first required by server.js.
  const { userFromToken, accessBlock } = require('../middleware/authMiddleware');

  io = new Server(server, {
    maxHttpBufferSize: 1e4, // the screens only send a table id or a login
    cors: {
      // Reflects whatever origin connects, same policy as the REST API in app.js —
      // a mismatched hardcoded origin here would silently block the handshake
      // while REST calls kept working, making it look like a random flaky bug.
      origin: true,
    },
  });

  io.on('connection', (socket) => {
    // One table at a time, or one visitor could fill the memory with thousands of rooms.
    socket.on('join_table', (tableId) => {
      if (typeof tableId !== 'string' || tableId.length > 64) return;
      for (const room of socket.rooms) if (room.startsWith('table:')) socket.leave(room);
      socket.join(`table:${tableId}`);
    });

    // Staff screens send their login token; the room comes from the account's
    // restaurant, never from the client, so nobody can listen to another kitchen.
    // printer: true or false when this computer's print switch is on or off; left out by the other screens.
    socket.on('join_kitchen', async (token, printer) => {
      const user = token ? await userFromToken(token) : null;
      if (!user || !user.restaurant || (await accessBlock(user))) return;
      socket.data.token = token;
      socket.join([kitchenRoom(user.restaurant), `staff:${user._id}`]);
      if (printer === true && user.role !== 'waiter') socket.join(printerRoom(user.restaurant));
      if (printer === false) socket.leave(printerRoom(user.restaurant));
    });
  });

  return io;
}

// After a login was removed, turned off or changed: its open screens that may no longer listen stop getting orders.
// The website then shows the login page, or connects again if it has a newer login.
async function recheckStaff(userId) {
  const { userFromToken, accessBlock } = require('../middleware/authMiddleware');
  for (const id of [...(io?.sockets.adapter.rooms.get(`staff:${userId}`) || [])]) {
    const socket = io.sockets.sockets.get(id);
    if (!socket) continue;
    const user = await userFromToken(socket.data.token);
    if (!user || (await accessBlock(user)) || !socket.rooms.has(kitchenRoom(user.restaurant))) socket.disconnect(true);
  }
}

// Prints on one counter computer, the last one that joined, so two of them never print the same bill.
// false: no computer has its printer switched on, or it did not answer.
async function printAtCounter(restaurantId, job) {
  const id = [...(io?.sockets.adapter.rooms.get(printerRoom(restaurantId)) || [])].pop();
  const socket = id && io.sockets.sockets.get(id);
  if (!socket) return false;
  return socket.timeout(6000).emitWithAck('print_bill', job).then(() => true, () => false);
}

function getIO() {
  if (!io) {
    throw new Error('Socket.io not initialized. Call initSocket(server) first.');
  }
  return io;
}

module.exports = { initSocket, getIO, kitchenRoom, recheckStaff, printAtCounter };
