
const http = require('http');
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();
const { sequelize, dbConnect } = require('./config/dbConnect');
const socketServer = require('./socketServer');
const courses = require('./Routes/coursesRoutes');
const userRoute = require('./Routes/userRoutes');
const chatRoutes = require('./Routes/chatRouters');
const messageRoutes = require('./Routes/messageRoutes');
const groupRoutes = require('./Routes/groupRoutes');
const { app, server } = require('./Socket/socket');

app.use('/api/webhook', express.raw({ type: 'application/json' }));


app.use(bodyParser.json());

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.urlencoded({ extended: true }));

dbConnect();

sequelize.sync({ alter: true })
  .then(() => console.log("All models synchronized"))
  .catch(err => console.error("Model sync failed:", err));


app.use(express.json());
app.use(cors());
app.use('/api', courses);
app.use('/user', userRoute);
app.use('/api/chat', chatRoutes);
app.use('/api/message', messageRoutes);
app.use('/api/group', groupRoutes);

app.get('/', (req, res) => {
  res.send('API is running...');
});

server.listen(process.env.PORT, () => {
  console.log('Server on=====',process.env.PORT);
});

