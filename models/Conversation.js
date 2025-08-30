const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/dbConnect');

const Conversation = sequelize.define('Conversation', {
  conversation_id_pk: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  isGroupChat: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  groupName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  groupImage: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  lastMessage: {
    type: DataTypes.STRING,
    allowNull: true,
  },
}, {
  tableName: 'conversations',
});

// REMOVE: Conversation.sync({ alter: true });
module.exports = Conversation;

