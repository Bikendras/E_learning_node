const express = require('express');
const router = express.Router();
const groupChat = require('../Controllers/groupController');
const verify = require('../midilware/verify');


router.post('/create', verify, groupChat.createGroupChat);

module.exports = router;