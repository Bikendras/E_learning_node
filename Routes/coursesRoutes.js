const express = require('express');
const router = express.Router();
const CourseController = require('../Controllers/courseController');
const verify = require('../midilware/verify');
const bodyParser = require('body-parser');


router.post('/create-payment-intent', verify, CourseController.createPaymentintent);
router.post('/webhook', express.raw({ type: 'application/json' }), CourseController.handleStripeWebhook);
router.post('/get/transaction', verify, CourseController.get_transaction);
router.post('/refund', verify, CourseController.refundPayment);
router.post('/get/student', verify, CourseController.get_students );
router.post('/get/teacher', verify, CourseController.get_teachers );
router.post('/get/all', verify, CourseController.get_all );
router.get('/payment-details/:id', verify, CourseController.payment_detail );


module.exports = router;

