// models/Transaction.js
const { DataTypes } = require("sequelize");
const { sequelize } = require('../config/dbConnect');

const Transaction = sequelize.define("Transaction", {
  transaction_id_pk: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    payment_intent_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    client_secret: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    amount: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING,
    },
    user_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    course_id: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    check_refund: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    refund_amount: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    date: {
      type: DataTypes.DATE,
    },
  },
  {
    tableName: "transactions",
    timestamps: true,
  }
);

// Transaction.sync({ alter: true });
module.exports = Transaction;


