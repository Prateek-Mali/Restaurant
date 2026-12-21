const { Server } = require('socket.io');

let io = null;

// Each restaurant's kitchen screens share one room, so an order only ever rings
// in the kitchen of the restaurant it was placed at.
function kitchenRoom(restaurantId) {
  return `kitchen:${restaurantId}`;
}

function initSocket(server) {
  // Required lazily: the auth middleware pulls in models, which must not load
  // before this module is first required by server.js.
  const { userFromToken, accessBlock } = require('../middleware/authMiddleware');

  io = new Server(server, {
    cors: {
      // Reflects whatever origin connects, same policy as the REST API in app.js —
      // a mismatched hardcoded origin here would silently block the handshake
      // while REST calls kept working, making it look like a random flaky bug.
      origin: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('join_table', (tableId) => {
      socket.join(`table:${tableId}`);
    });

    // Staff screens send their login token; the room comes from the account's
    // restaurant, never from the client, so nobody can listen to another kitchen.
    socket.on('join_kitchen', async (token) => {
      const user = token ? await userFromToken(token) : null;
      if (!user || !user.restaurant || (await accessBlock(user))) return;
      socket.join(kitchenRoom(user.restaurant));
    });
  });

  return io;
}

function getIO() {
  if (!io) {
    throw new Error('Socket.io not initialized. Call initSocket(server) first.');
  }
  return io;
}

module.exports = { initSocket, getIO, kitchenRoom };
