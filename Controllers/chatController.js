const { sequelize } = require("../config/dbConnect");
const { Op } = require("sequelize");
const Conversation = require("../models/Conversation");
const Register = require("../models/Register");
const Message = require("../models/Message");
const GroupMember = require("../models/GroupMember");
const { io, getReceiverSocketId } = require("../Socket/socket");

module.exports = {
  createOrGetConversation: async (req, res) => {
    Conversation.hasMany(GroupMember, { foreignKey: 'conversationId' });
    GroupMember.belongsTo(Conversation, { foreignKey: 'conversationId' });
    GroupMember.belongsTo(Register, { foreignKey: 'userId' });
    Register.hasMany(GroupMember, { foreignKey: 'userId' });

    const { receiverId, groupName, members } = req.body;
    const senderId = req.user.user_id_pk;
  
    if (!senderId) {
      return res.status(401).json({ message: 'Unauthorized: User ID not found in token.' });
    }
  
    try {
      // ------------------------------
      // 🟩 Handle One-to-One Chat
      // ------------------------------
      if (receiverId) {
        if (receiverId === senderId) {
          return res.status(400).json({ message: 'You cannot create a conversation with yourself.' });
        }
  
        const newConversation = await Conversation.create({
          isGroupChat: false,
          lastMessage: null
        });
  
        await GroupMember.bulkCreate([
          { conversationId: newConversation.conversation_id_pk, userId: senderId },
          { conversationId: newConversation.conversation_id_pk, userId: receiverId }
        ]);
  
        const fullConversation = await Conversation.findByPk(newConversation.conversation_id_pk, {
          include: [
            {
              model: GroupMember,
              include: {
                model: Register,
                attributes: ['user_id_pk', 'first', 'last', 'role', 'profile_image']
              }
            }
          ]
        });
  
        return res.status(201).json(fullConversation);
      }
  
      // ------------------------------
      // 🟦 Handle Group Chat
      // ------------------------------
      if (!groupName || !members || !Array.isArray(members) || members.length === 0) {
        return res.status(400).json({ message: 'Group name and members (array of user IDs) are required.' });
      }
  
      const t = await sequelize.transaction();
      const uniqueMembers = Array.from(new Set([...members, senderId]));
  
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
  
      const newGroupConversation = await Conversation.create({
        isGroupChat: true,
        groupName: groupName,
        lastMessage: null
      }, { transaction: t });
  
      const groupMembersToCreate = uniqueMembers.map(userId => ({
        conversationId: newGroupConversation.conversation_id_pk,
        userId: userId,
      }));
  
      await GroupMember.bulkCreate(groupMembersToCreate, { transaction: t });
      await t.commit();
  
      const createdGroup = await Conversation.findByPk(newGroupConversation.conversation_id_pk, {
        include: [{
          model: GroupMember,
          include: {
            model: Register,
            attributes: ['user_id_pk', 'first', 'last', 'role', 'profile_image']
          }
        }]
      });
  
      uniqueMembers.forEach(memberId => {
        const receiverSocketId = getReceiverSocketId(memberId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('newGroupChat', createdGroup);
        }
      });
  
      res.status(201).json(createdGroup);
    } catch (error) {
      console.error('Error creating conversation:', error);
      res.status(500).json({
        message: 'Failed to create conversation. Please try again.',
        errorDetail: error.message
      });
    }
  },

  getConversations: async (req, res) => {
    try {
      const userId = req.user.user_id_pk;

      Conversation.hasMany(GroupMember, { foreignKey: 'conversationId' });
      GroupMember.belongsTo(Register, { foreignKey: 'userId' });
      GroupMember.belongsTo(Conversation, { foreignKey: 'conversationId' });

      // const conversations = await Conversation.findAll({
      //   // where: {
      //   //   isGroupChat: true
      //   // },
      //   include: [
      //     {
      //       model: GroupMember,
      //       // where: { userId },
      //       include: {
      //         model: Register,
      //         attributes: ['user_id_pk', 'first', 'last', 'profile_image']
      //       }
      //     }
      //   ],
      //   where: {
      //     '$GroupMembers.userId$': userId
      //   },
      //   order: [['updatedAt', 'DESC']]
      // });


      const conversations = await Conversation.findAll({
        include: [
          {
            model: GroupMember,
            include:[{
              model: Register,
              attributes: ['user_id_pk', 'first', 'last', 'profile_image', 'role']
            }]
          }
        ],
        where: {
          conversation_id_pk: {
            [Op.in]: sequelize.literal(`(
              SELECT "conversationId" FROM "group_members"
              WHERE "userId" = '${userId}'
            )`)
          }
        },
        order: [['updatedAt', 'DESC']]
      });

      res.status(200).json(conversations);
    } catch (error) {
      console.error('Error getting conversations:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  }

};
