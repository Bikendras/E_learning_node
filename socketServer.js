const { Server } = require('socket.io');

const socketServer = (server) => {
  const io = new Server(server, {
    cors: {
      origin: "*", // In production, set your frontend URL here
      methods: ["GET", "POST"]
    }
  });

  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
  
    socket.on('callUser', (data) => {
      io.to(data.userToCall).emit('incomingCall', { signal: data.signalData, from: data.from });
    });
  
    socket.on('answerCall', (data) => {
      io.to(data.to).emit('callAccepted', data.signal);
    });
  
    socket.on('disconnect', () => {
      io.emit('callEnded');
    });
  });
  

};

module.exports = socketServer;
