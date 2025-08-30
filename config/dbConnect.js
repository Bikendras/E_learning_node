
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(process.env.POSTGRES_URL, {
  dialect: 'postgres',
  logging: false,
});

const dbConnect = async () => {
  try {
    await sequelize.authenticate();
    console.log('DB connected successfully.');
  } catch (err) {
    console.error('Unable to connect to the database:', err.message);
  }
};
// // dbConnect
module.exports = { sequelize, dbConnect };

