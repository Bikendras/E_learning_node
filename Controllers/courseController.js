const Stripe = require("stripe");
const { Op,  col, cast, where, } = require('sequelize');
const { dbConnect, sequelize } = require("../config/dbConnect");
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const useMessage = require('../message');
const Transaction = require("../models/Transaction");
const Register = require("../models/Register");
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const jwt = require('jsonwebtoken');





module.exports = {
  
  createPaymentintent: async (req, res) => {
    const { amount, currency, courseId } = req.body;
    try {
      const token = req.headers.authorization?.split(' ')[1];
      const paymentIntent = await stripe.paymentIntents.create({
        amount,
        currency: currency,
        automatic_payment_methods: { enabled: true },
        metadata: { courseId: courseId, token: token },
      });
      res.send({
        clientSecret: paymentIntent.client_secret, status: true, message: "Payment request",
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  },

  handleStripeWebhook: async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;
  
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
      console.error("Webhook signature verification failed:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    let paymentIntent = event.data.object;
    const metadata = paymentIntent.metadata || {};
    let user_id = null;
  
    if (metadata.token) {
      try {
        const decoded = jwt.verify(metadata.token, process.env.PRIVATE_KEY);
        user_id = decoded.user_id_pk;
      } catch (err) {
        console.error("JWT decode failed:", err.message);
      }
    }
  
    // 👇 Detect the event type
    switch (event.type) {
      case "payment_intent.succeeded":
        await Transaction.create({
          user_id,
          payment_intent_id: paymentIntent.id,
          client_secret: paymentIntent.client_secret,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
          course_id: metadata.courseId,
          status: "succeeded",
          date: new Date(),
        });
        break;
  
      case "payment_intent.payment_failed":
        await Transaction.create({
          user_id,
          payment_intent_id: paymentIntent.id,
          client_secret: paymentIntent.client_secret,
          amount: paymentIntent.amount,
          currency: paymentIntent.currency,
          course_id: metadata.courseId,
          status: "failed",
          date: new Date(),
        });
        break;
  
      case "charge.refunded":
        const refundData = event.data.object;
        const originalPaymentIntent = await stripe.paymentIntents.retrieve(refundData.payment_intent);
        const courseId = originalPaymentIntent?.metadata?.courseId;
        const clientSecret = originalPaymentIntent?.client_secret;

        if (!clientSecret || !courseId) {
          console.warn("Missing clientSecret or courseId in refund webhook.");
          return;
        }

        const existingTransaction = await Transaction.findOne({
          where: { payment_intent_id: refundData.payment_intent, check_refund: true },
        });
        if (existingTransaction) {
          console.log(`This transaction ${refundData.payment_intent} already refunded.`);
        } else {
          await Transaction.update({ check_refund: true }, { where: { payment_intent_id: refundData.payment_intent }});
          const amountInDollars = Number(refundData.amount_refunded);
          const refundAmount = amountInDollars - (amountInDollars * 15 / 100);
          await Transaction.create({
            user_id: user_id || null,
            payment_intent_id: refundData.payment_intent,
            client_secret: clientSecret,
            amount: refundData.amount_refunded,
            refund_amount: refundAmount,
            currency: refundData.currency,
            course_id: courseId,
            status: "refunded",
            check_refund: true,
            date: new Date(),
          });
          console.log(`New refunded transaction created for ${refundData.payment_intent}`);
        }
        break;
  
      case "payment_intent.processing":
      case "payment_intent.requires_action":
      case "payment_intent.amount_capturable_updated":
      case "payment_intent.canceled":
      case "payment_intent.partially_funded":
        // Optional: track additional states if needed
        console.log(`ℹ️ Payment Intent ${event.type}:`, paymentIntent.id);
        break;
  
      default:
        console.log(`⚠️ Unhandled event type ${event.type}`);
    }
  
    res.status(200).send('Webhook received');
  },

  get_transaction: async (req, res) => {
    try {
      const { type, skip = 0, take = 10, order, is_search = 0, searchterm = "" } = req.body;

      const token = req.headers.authorization?.split(' ')[1];
      const decoded = jwt.verify(token, process.env.PRIVATE_KEY);
      let user_id = decoded.user_id_pk;

      if (!user_id === "" || !user_id === undefined || !user_id === null ) {
        return res.status(400).json({ message: 'please login first' });
      }
  
      const whereClause = {
        user_id: user_id
      };
  
      if (is_search && searchterm) {
        whereClause[Op.or] = [
          { course_id: { [Op.like]: `%${searchterm}%` } },
          { status: { [Op.like]: `%${searchterm}%` } },
          { currency: { [Op.like]: `%${searchterm}%` } },
          // { amount: { [Op.like]: `%${searchterm}%` } },
          // { refund_amount: { [Op.like]: `%${searchterm}%` } },
          where(cast(col('amount'), 'TEXT'), { [Op.like]: `%${searchterm}%` }),
          where(cast(col('refund_amount'), 'TEXT'), { [Op.like]: `%${searchterm}%` }),
        ];
      }  
      
      const data_with_pagination = await Transaction.findAndCountAll({
        attributes: { },
        where: whereClause,
        offset: parseInt(skip),
        limit: parseInt(take),
        order: [[order[0], order[1]]],
      });
  
      return res.status(200).json({
        success: true,
        total: data_with_pagination.count,
        data: data_with_pagination.rows,
      });
    } catch (error) {
      console.error('Error fetching teacher data:', error);
      return res.status(500).json({ message: 'Internal Server Error' });
    }
  },

  refundPayment: async (req, res) => {
    const { payment_intent_id } = req.body;
  
    try {
      const paymentIntent = await stripe.paymentIntents.retrieve(payment_intent_id);
      
      // Use latest_charge directly (this is reliable)
      const chargeId = paymentIntent.latest_charge;
  
      if (!chargeId) {
        return res.status(404).json({
          message: "No charge ID found for this payment intent",
          success: false,
        });
      }
  
      // Issue the refund using the charge ID
      const refund = await stripe.refunds.create({ charge: chargeId });
  
      // Update the DB transaction status
      // await Transaction.update(
      //   { status: 'refunded' },
      //   { where: { payment_intent_id } }
      // );
  
      res.status(200).json({ message: "Refund successful", refund, success: true });
    } catch (err) {
      console.error("Refund error:", err.message);
      res.status(500).json({ message: "Refund failed", error: err.message, success: false });
    }
  },

  get_students: async (req, res) => {
    try {
      const { type, skip = 0, take = 10, order } = req.body;
  
      const validTypes = ['STUDENT'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ message: 'Invalid type. Must be STUDENT' });
      }
      
      const data_with_pagination = await Register.findAndCountAll({
        attributes: { exclude: ['token', 'passwordResetToken', 'password'] },
        where: { role: type },
        offset: parseInt(skip),
        limit: parseInt(take),
        order: [[order[0], order[1]]],
      });
  
      return res.status(200).json({
        success: true,
        total: data_with_pagination.count,
        data: data_with_pagination.rows,
      });
    } catch (error) {
      console.error('Error fetching student data:', error);
      return res.status(500).json({ message: 'Internal Server Error' });
    }
  },

  get_teachers: async (req, res) => {
    try {
      const { type, skip = 0, take = 10, order, is_search = 0, searchterm = "" } = req.body;
  
      const validTypes = ['TEACHER'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ message: 'Invalid type. Must be TEACHER' });
      }
  
      const whereClause = {
        role: type,
      };
  
      if (is_search && searchterm) {
        whereClause[Op.or] = [
          { first: { [Op.like]: `%${searchterm}%` } },
          { last: { [Op.like]: `%${searchterm}%` } },
          { email: { [Op.like]: `%${searchterm}%` } },
          { mobile: { [Op.like]: `%${searchterm}%` } },
          { subject_name: { [Op.like]: `%${searchterm}%` } },
        ];
      }
  
      const data_with_pagination = await Register.findAndCountAll({
        attributes: { exclude: ['token', 'passwordResetToken', 'password'] },
        where: whereClause,
        offset: parseInt(skip),
        limit: parseInt(take),
        order: [[order[0], order[1]]],
      });
  
      return res.status(200).json({
        success: true,
        total: data_with_pagination.count,
        data: data_with_pagination.rows,
      });
    } catch (error) {
      console.error('Error fetching teacher data:', error);
      return res.status(500).json({ message: 'Internal Server Error' });
    }
  },

  get_all: async (req, res) => {
    try {
      const { order, is_search = 0, searchterm = "" } = req.body;
  
      const whereClause = {
        role: { [Op.notLike]: `%ADMIN%` },
      };
  
      if (is_search && searchterm) {
        whereClause[Op.or] = [
          { first: { [Op.like]: `%${searchterm}%` } },
          { last: { [Op.like]: `%${searchterm}%` } },
          { email: { [Op.like]: `%${searchterm}%` } },
          { mobile: { [Op.like]: `%${searchterm}%` } },
          { subject_name: { [Op.like]: `%${searchterm}%` } },
        ];
      }
  
      const data = await Register.findAndCountAll({
        attributes: { exclude: ['token', 'passwordResetToken', 'password'] },
        where: whereClause,
        order: [[order[0], order[1]]],
      });
  
      return res.status(200).json({
        success: true,
        total: data.count,
        data: data.rows,
      });
    } catch (error) {
      console.error('Error fetching teacher data:', error);
      return res.status(500).json({ message: 'Internal Server Error' });
    }
  },

  payment_detail: async (req, res) => {
    try {
      
      const paymentIntent = await stripe.paymentIntents.retrieve(req?.params?.id);
      return res.status(200).json({
        success: true,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
        created: paymentIntent.created
      });
    } catch (error) {
      console.error("Error fetching payment intent:", error);
      res.status(500).json({ error: "Failed to fetch payment details" });
    }
  }


};
