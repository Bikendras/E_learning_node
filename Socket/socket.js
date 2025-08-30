// server/socket/socket.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.REACT_APP_API_URL || 'http://localhost:3000', // Adjust for your frontend URL
    methods: ["GET", "POST"]
  }
});

// IMPORTANT: Use a Map for onlineUsers for efficient lookup
// This map will store userId -> socketId
const onlineUsers = new Map();

/**
 * Helper function to get the socket ID of a specific user.
 * This function needs to be exported so other modules can use it.
 * @param {string} userId - The user's unique ID.
 * @returns {string | undefined} The socket ID if the user is online, otherwise undefined.
 */
const getReceiverSocketId = (receiverId) => {
  return onlineUsers.get(receiverId);
};

// Main Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);

  // Event: addUser (when a user logs in and connects their socket)
  // This updates the onlineUsers map
  // socket.on('addUser', (userId) => {
  //   if (userId) { // Ensure userId is valid before adding to map
  //     onlineUsers.set(userId, socket.id); // Add or update userId with current socket.id
  //   }
  //   // Emit the list of currently online user IDs to all connected clients
  //   io.emit('getOnlineUsers', Array.from(onlineUsers.keys()));
  //   console.log('Online users map updated:', onlineUsers);
  // });

  const userId = socket.handshake.query.userId;
  if (userId) {
    onlineUsers.set(userId, socket.id);

    io.emit("getOnlineUsers", Array.from(onlineUsers.keys()));
  }

  // Handle send message (for direct/private messages)
  socket.on('sendMessage', ({ senderId, receiverId, content, conversationId }) => {
    const receiverSocket = getReceiverSocketId(receiverId); // Use the exported helper
    if (receiverSocket) {
      // Emit to the specific receiver
      io.to(receiverSocket).emit('getMessage', { senderId, content, conversationId });
      // You might also want to emit back to sender for confirmation/UI update
      // io.to(socket.id).emit('messageSent', { status: 'success', messageId: '...' });
    } else {
      console.log(`User ${receiverId} is not online.`);
      // Optionally emit a 'userOffline' event back to the sender
    }
  });

  // Handle group message
  socket.on('sendGroupMessage', ({ senderId, conversationId, content, groupMembers }) => {
    groupMembers.forEach(memberId => {
      if (memberId !== senderId) {
        const receiverSocket = getReceiverSocketId(memberId); // Use the exported helper
        if (receiverSocket) {
          io.to(receiverSocket).emit('getGroupMessage', { senderId, conversationId, content });
        } else {
          console.log(`Group member ${memberId} is not online.`);
        }
      }
    });
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    // Remove the disconnected user from the onlineUsers map
    // Iterate through map entries to find the user by their socket.id
    for (let [userId, socketId] of onlineUsers.entries()) {
      if (socketId === socket.id) {
        onlineUsers.delete(userId); // Remove the entry
        break; // Exit loop once found and deleted
      }
    }
    // Emit the updated list of online user IDs to all connected clients
    io.emit('getOnlineUsers', Array.from(onlineUsers.keys()));
    console.log('Online users map after disconnect:', onlineUsers);
  });

});
module.exports = { app, server, io, getReceiverSocketId };





