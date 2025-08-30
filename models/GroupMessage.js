// models/GroupMessage.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/dbConnect');

const GroupMessage = sequelize.define('GroupMessage', {
  message_id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  group_id: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  sender_id: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  message_text: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
}, {
  tableName: 'group_messages',
});

// GroupMessage.sync({ alter: true });
module.exports = GroupMessage;
