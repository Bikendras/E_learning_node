const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/dbConnect');
// REMOVE: const Register = require('./Register');
// REMOVE: const Conversation = require('./Conversation');

const Message = sequelize.define('Message', {
  message_id_pk: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  conversationId: {
    type: DataTypes.UUID,
    allowNull: false,

  },
  senderId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM("sent", "delivered", "seen"),
    defaultValue: "sent",
  }

}, {
  tableName: 'messages',
});

Message.sync({ alter: true });
module.exports = Message;