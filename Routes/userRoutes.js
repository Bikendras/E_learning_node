const express = require('express');
const router = express.Router();
const UserController = require('../Controllers/userController');
const verify = require('../midilware/verify');
const multer = require('multer');


const storage = multer.memoryStorage();
const upload = multer({ storage });

router.post('/register', upload.single('profile_image'), UserController.createUser);
// router.post('/register', UserController.createUser);
router.post('/login', UserController.login);
router.post('/google-login', UserController.googleLogin);

router.post('/check/username', UserController.checkUsername);
router.get('/findAllUser', verify, UserController.findAll);
router.get('/specificUser/:email', verify, UserController.specificUser);
router.post('/forgetpassword', UserController.forgetPasswordApi);
router.post('/resetPassword/:passwordResetToken', UserController.resetPassword);

module.exports = router;


