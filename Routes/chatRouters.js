
const express = require('express');
const router = express.Router();
const chat = require('../Controllers/chatController');
const verify = require('../midilware/verify');

router.post('/conversations', verify, chat.createOrGetConversation);
router.get('/conversations', verify, chat.getConversations);

module.exports = router;