
// controller/messageController.js
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const Register = require('../models/Register');
const GroupMember = require('../models/GroupMember')

const { io, getReceiverSocketId } = require('../Socket/socket');

module.exports = {

sendMessage: async (req, res) => {
  try {
    const { conversationId, content } = req.body;
    const senderId = req.user.user_id_pk;

    // Setup valid associations
    Conversation.belongsToMany(Register, { through: 'UserConversations', foreignKey: 'conversationId' });
    Register.belongsToMany(Conversation, { through: 'UserConversations', foreignKey: 'userId' });
    Conversation.hasMany(GroupMember, { foreignKey: 'conversationId' });
    GroupMember.belongsTo(Register, { foreignKey: 'userId' });
    Message.belongsTo(Register, { foreignKey: 'senderId' });
    const conversation = await Conversation.findByPk(conversationId, {
      include: [
        {
          model: Register,
          through: [{ model: 'UserConversations', attributes: [] }],
          attributes: ['user_id_pk']
        },
        {
          model: GroupMember,
          include: {
            model: Register,
            attributes: ['user_id_pk']
          }
        }
      ]
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // let isMember = false;
    // if (conversation.isGroupChat) {
    //   isMember = conversation.GroupMembers?.some(member => member.userId === senderId);
    // } else {
    //   isMember = conversation.Registers?.some(user => user.user_id_pk === senderId);
    // }
    // if (!isMember) {
    //   return res.status(403).json({ message: 'You are not a member of this conversation' });
    // }

    const newMessage = await Message.create({
      conversationId,
      senderId,
      content,
      status: "sent"
    });

    await conversation.update({ lastMessage: content, updatedAt: new Date() });

    const messageWithSender = await Message.findByPk(newMessage.message_id_pk, {
      include: {
        model: Register,
        attributes: ['user_id_pk', 'first', 'last', 'profile_image']
      },
      // raw: true,
      // nest: true
    });
    messageWithSender.conversationId = conversationId;

    if (conversation.isGroupChat) {
      const members = conversation.GroupMembers.map(member => member.userId);
      members.forEach(memberId => {
        if (memberId.toString() !== senderId.toString()) {
          const receiverSocketId = getReceiverSocketId(memberId);
          if (receiverSocketId) {
            io.to(receiverSocketId).emit('newMessage', messageWithSender);
          }
        }
      });
    } else {
      // const receiver = conversation.Registers.find(user => user.user_id_pk !== senderId);
      // const senderSocketId = getReceiverSocketId(senderId);
      // const receiverSocketId = getReceiverSocketId(receiver?.user_id_pk);

      // if (senderSocketId) io.to(senderSocketId).emit('newMessage', messageWithSender);
      // if (receiverSocketId) io.to(receiverSocketId).emit('newMessage', messageWithSender);
      const otherParticipant = conversation.GroupMembers.find(member => member.userId.toString() !== senderId.toString());

        const receiverSocketId = getReceiverSocketId(otherParticipant?.userId);

        if (receiverSocketId) {
          io.to(receiverSocketId).emit('newMessage', messageWithSender);
        }
    }

    res.status(201).json(messageWithSender);
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
},

getMessages: async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.user_id_pk;

    // Setup associations (once per function to avoid circular errors)
    Conversation.belongsToMany(Register, { through: 'UserConversations', foreignKey: 'conversationId', });
    Register.belongsToMany(Conversation, { through: 'UserConversations', foreignKey: 'userId', });
    Conversation.hasMany(GroupMember, { foreignKey: 'conversationId' });
    GroupMember.belongsTo(Register, { foreignKey: 'userId' });
    Message.belongsTo(Register, { foreignKey: 'senderId' });

    // Fetch conversation to check if user is authorized
    const conversation = await Conversation.findByPk(conversationId, {
      include: [
        {
          model: Register,
          through: { attributes: [] },
          attributes: ['user_id_pk']
        },
        {
          model: GroupMember,
          attributes: ['userId'],
        }
      ],
    });
    
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    // let isMember = false;
    // if (conversation.isGroupChat) {
    //   isMember = conversation.GroupMembers?.some(m => m.userId === userId);
    // } else {
    //   isMember = conversation.Registers?.some(r => r.user_id_pk === userId);
    // }

    // if (!isMember) {
    //   return res.status(403).json({ message: 'You are not authorized to view this conversation' });
    // }

    const messages = await Message.findAll({
      where: { conversationId },
      include: [
        {
          model: Register,
          attributes: ['user_id_pk', 'first', 'last', 'profile_image']
        }
      ],
      order: [['createdAt', 'ASC']]
    });

    res.status(200).json(messages);
  } catch (error) {
    console.error('Error getting messages:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
},


updateMessageStatus:  async (req, res) => {
  try {
    const { status } = req.body; // "delivered" or "seen"
    const message = await Message.findByPk(req.params.id);

    if (!message) return res.status(404).json({ message: "Message not found" });

    // await message.update({ status });
    message.status = status;
    await message.save();

    // socket emit
    req.io.to(message.conversationId).emit("messageStatusUpdated", {
      messageId: message.message_id_pk,
      status,
    });

    res.json(message);
  } catch (error) {
    console.error("Error updating status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
},

};

