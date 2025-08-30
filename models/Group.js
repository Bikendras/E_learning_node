// models/Group.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/dbConnect');

const Group = sequelize.define('Group', {
  group_id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  group_name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'groups',
});

// Group.sync({ alter: true });
module.exports = Group;
