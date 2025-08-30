const { sequelize } = require('../config/dbConnect');
const Conversation = require('../models/Conversation');
const Register = require('../models/Register');
const GroupMember = require('../models/GroupMember');
// const Message = require('../models/Message');
const { Op } = require('sequelize');
const { io, getReceiverSocketId } = require('../socket/socket'); // Import Socket.IO instance and helper


module.exports = {

  createGroupChat: async (req, res) => {

    // Group association setup
    Conversation.hasMany(GroupMember, { foreignKey: 'conversationId',as: 'groupMembers' });
    // , targetKey: "conversation_id_pk"
    GroupMember.belongsTo(Conversation, { foreignKey: 'conversationId', as: 'conversation' });
    GroupMember.belongsTo(Register, { foreignKey: 'userId', as: 'user' });
    Register.hasMany(GroupMember, { foreignKey: 'userId', as: 'groupMemberships' });

    const t = await sequelize.transaction();
    let createdGroup = null;

    try {
      const { groupName, members } = req.body;
      const adminId = req.user.user_id_pk;

      console.log("======adminId========", adminId);

      if (!adminId) {
        await t.rollback();
        return res.status(401).json({ message: 'Unauthorized: User ID not found in token.' });
      }

      if (!groupName || !members || !Array.isArray(members) || members.length === 0) {
        await t.rollback();
        return res.status(400).json({ message: 'Group name and members (array of user IDs) are required.' });
      }

      const uniqueMembers = Array.from(new Set([...members, adminId]));

      if (uniqueMembers.length < 2) {
        await t.rollback();
        return res.status(400).json({ message: 'A group chat requires at least two participants.' });
      }

      const existingUsers = await Register.findAll({
        where: {
          user_id_pk: {
            [Op.in]: uniqueMembers
          }
        },
        attributes: ['user_id_pk']
      });

      if (existingUsers.length !== uniqueMembers.length) {
        const foundUserIds = existingUsers.map(user => user.user_id_pk);
        const notFoundUserIds = uniqueMembers.filter(id => !foundUserIds.includes(id));
        await t.rollback();
        return res.status(400).json({
          message: `One or more members not found: ${notFoundUserIds.join(', ')}`
        });
      }

      // Create the new Conversation (Group Chat)
      const newGroupConversation = await Conversation.create({
        isGroupChat: true,
        groupName: groupName,
        lastMessage: null,
      }, { transaction: t });


      

      // Add members to the GroupMember table
      const groupMembersToCreate = uniqueMembers.map(userId => ({
        conversationId: newGroupConversation.conversation_id_pk,
        userId: userId,
      }));

      await GroupMember.bulkCreate(groupMembersToCreate, { transaction: t });

      await t.commit();
      console.log('Transaction committed successfully.');

      try {
        createdGroup = await Conversation.findByPk(newGroupConversation.conversation_id_pk, {
          include: [{
            model: GroupMember,
            as: 'groupMembers',
            include: {
              model: Register,
              as: 'user',
              attributes: ['user_id_pk', 'first', 'last', 'role', 'profile_image']
            }
          }]
        });

        if (!createdGroup) {
          console.error("Error: Created group not found after fetching by PK.");
          return res.status(500).json({ message: 'Group created but failed to retrieve details.' });
        }

        // Notify all members about the new group via socket.io
        uniqueMembers.forEach(memberId => {
          const receiverSocketId = getReceiverSocketId(memberId); // This will now resolve to the function
          if (receiverSocketId) {
            io.to(receiverSocketId).emit('newGroupChat', createdGroup);
          }
        });

        res.status(201).json(createdGroup);

      } catch (fetchError) {
        console.error('Error fetching/notifying after transaction commit:', fetchError);
        res.status(500).json({
          message: 'Group created successfully, but failed to retrieve full details or notify members.',
          errorDetail: fetchError.message,
          stack: process.env.NODE_ENV === 'development' ? fetchError.stack : undefined
        });
      }

    } catch (error) {
      if (t.finished !== 'commit') {
        await t.rollback();
        console.log('Transaction rolled back due to error.');
      } else {
        console.error('Error occurred but transaction was already committed (should not happen now):', error);
      }
      console.error('Error creating group chat (before commit):', error);
      res.status(500).json({
        message: 'Failed to create group. Please try again.',
        errorDetail: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  },


};



