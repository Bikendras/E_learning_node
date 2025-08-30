const express = require('express');
const router = express.Router();
const message = require('../Controllers/messageController');
const verify = require('../midilware/verify');


router.post('/messages', verify, message.sendMessage);
router.get('/messages/:conversationId', verify, message.getMessages);
router.put("/:id/status", verify, message.updateMessageStatus);

module.exports = router;