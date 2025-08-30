const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/dbConnect');

const GroupMember = sequelize.define('GroupMember', {
  group_member_id_pk: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  conversationId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false
  },
}, {
  tableName: 'group_members',
});
// REMOVE: GroupMember.sync({ alter: true });
module.exports = GroupMember;