const nodemailer = require('nodemailer');
const Register = require('../models/Register');
const puppeteer = require('puppeteer');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cloudinary = require('cloudinary').v2;
const useMessage = require('../message');
const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const streamifier = require("streamifier");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const transporter = nodemailer.createTransport({
  // service: 'gmail',
  host: process.env.SMTP_HOST, // provider or host name
  port: process.env.SMTP_PORT,
  // secure:  process.env.SMTP_SECURE,
  auth: {
    user: process.env.EMAIL_USERNAME,  // your Gmail
    pass: process.env.EMAIL_PASSWORD,  // app-specific password
  },
});


module.exports = {

  createUser: async (req, res) => {
    try {
      const {
        first, last, email, mobile,
        subject_name, username, password, confirmpassword
      } = req.body;
    
      if (password !== confirmpassword) {
        return res.status(401).json({
          message: useMessage.PASSWORD_CONFIRMPASSWORD,
          success: false,
        });
      }
  
      const userExist = await Register.findOne({ where: { email } });
      if (userExist) {
        return res.status(401).json({
          message: useMessage.ALREADY_EXIT,
          success: false,
        });
      }
  
      let imageUrl = null;
      if (req?.file) {
        const uploadedImage = await cloudinary.uploader.upload_stream(
          { resource_type: "image", folder: "e-learning" },
          (error, result) => {
            if (error) throw error;
            imageUrl = result?.secure_url;
  
            // Save user only after successful image upload
            saveUser(imageUrl);
          }
        );
  
        // Pipe file buffer into cloudinary upload
        streamifier.createReadStream(req?.file?.buffer).pipe(uploadedImage);
      } else {
        // If no image, proceed to save user
        saveUser(null);
      }
  
      // Save user function (called after image is uploaded)
      async function saveUser(profileImageUrl) {
        const hashPassword = await bcrypt.hash(password, 10);
        const data = await Register.create({
          first,
          last,
          email,
          mobile,
          subject_name,
          username,
          password: hashPassword,
          role: process.env.USER || "STUDENT",
          profile_image: profileImageUrl,
        });
  
        return res.status(201).json({
          success: true,
          message: useMessage.USER_CREATE,
          user: data,
        });
      }
    } catch (error) {
      console.error("❌ Registration error:", error.message);
      return res.status(500).json({ success: false, error: error.message });
    }
  },
  
  login: async (req, res) => {
    const { username, password } = req.body;
    try {
      if (username && password) {
        let findUser = await Register.findOne({ where: { username }, attributes: { exclude: ['token', 'passwordResetToken'] } });
        if (findUser) {
          bcrypt.compare(
            password,
            findUser.password,
            async function (err, result) {
              if (err) throw err;
              else if (result) {
                let token_payload ={
                  user_id_pk: findUser.user_id_pk, username: findUser.username, email: findUser.email, role: findUser.role
                }
                const token = jwt.sign(
                  { user_id_pk: findUser.user_id_pk },
                  process.env.PRIVATE_KEY,
                  { expiresIn: '9d', algorithm: 'HS256' }
                );
                const userUpdate = await Register.update(
                  { token },
                  { where: { username } }
                );
                if (userUpdate) {
                  delete findUser.password;
                  res.send({
                    message: useMessage.USER_LOGIN,
                    user: findUser,
                    role: findUser.role,
                    token: token,
                    success: true,
                  });
                }
              } else {
                res.status(401).json({
                  message: useMessage.INVALID_PASSWORD,
                  success: false,
                });
              }
            }
          );
        } else {
          res.status(401).json({
            message: useMessage.INVALID_EMAIL,
            success: false,
          });
        }
      } else {
        res.status(401).json({
          message: useMessage.ENTER_EMAIL_PASSWORD,
          success: false,
        });
      }
    } catch (error) {
      res.status(500).send({ error: error.message });
    }
  },

  googleLogin: async (req, res) => {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({ message: "Missing credential", success: false });
    }

    try {
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      const { email, name, picture } = payload;

      let findUser = await Register.findOne({ where: { email } });
      let isNew = false;
      let plainPassword = "";

      if (!findUser) {
        isNew = true;
        const username = email.split("@")[0];
        plainPassword = Math.random().toString(36).slice(-8);
        const hashedPassword = await bcrypt.hash(plainPassword, 10);

        findUser = await Register.create({
          first: name.split(" ")[0],
          last: name.split(" ")[1] || "",
          username,
          email,
          role: "student",
          password: hashedPassword,
          profile_image: picture,
        });

        await transporter.sendMail({
          // from: `"E-Learning" <${process.env.EMAIL_USERNAME}>`,
          from: process.env.EMAIL_USERNAME,
          to: email,
          subject: "Welcome to E-Learning",
          html: `
            <h3>Welcome to E-Learning</h3>
            <p>Your account has been created via Google Login.</p>
            <p><strong>Username:</strong> ${username}</p>
            <p><strong>Password:</strong> ${plainPassword}</p>
          `,
        });

      } else {
        const info = await transporter.sendMail({
          from: process.env.EMAIL_USERNAME,
          to: email,
          subject: "Account Already Exists",
          html: `
            <h3>Account Login Notice</h3>
            <p>Your account is already registered with E-Learning.</p>
            <p><strong>Username:</strong> ${findUser.username}</p>
          `,
        });
      }

      const token = jwt.sign(
        { user_id_pk: findUser.user_id_pk },
        process.env.PRIVATE_KEY,
        { expiresIn: '1d', algorithm: 'HS256' }
      );

      await Register.update({ token }, { where: { email } });
      delete findUser.password;

      res.status(200).json({
        message: isNew
          ? "Account created successfully! Login credentials sent to your email."
          : "You already have an account. We’ve emailed your username.",
        user: findUser,
        token,
        success: true,
        alreadyExists: !isNew,
      });

    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: "Google login failed", success: false });
    }
  },

  checkUsername: async (req, res) => {
    const { username, email } = req.body;
    let payload= {};
    if (username !== undefined && username !== null && username !== "") {
      payload = { username };
    } else if (email !== undefined && email !== null && email !== "") {
      payload = { email };
    }
  
    try {
        if (Object.keys(payload).length === 0) {
          return res.status(400).send({ error: "No username or email provided" });
        }
        
        const existingUser = await Register.findOne({ where: payload });
        if (existingUser) {
          return res.send({ exists: true });
        }
        return res.send({ exists: false });
    } catch (error) {
      console.error(error);
      return res.status(500).send({ error: "Server error" });
    }
  },
  

  findAll: async (req, res) => {
    try {
      const users = await Register.find({ role: 'user' }).populate({
        path: 'referralId',
        select: 'pdfPath-_id',
      });

      // .populate({
      //   path: 'userId',
      //   // match: {name: 'neelakshi',email: 'neelakshi@gmail.com'},
      //   // match: {email: {$regex: '.*bikendra.*', $options:'i' }} // yha wahi data lakar dega jiske gmail me bikendra exist kare ga uska data print karke dega....
      //   // match: {email: {$eq: 'bikendra@gmail.com'}} // data base me check karega jisme agar email jo likhi hai wo mil gayi to output display ho jayega....
      //   // match: {email: {$ne: 'mohan@gmail.com'}} // data base me check karega jisme yah gmail ko chod kar baki sare users ko display kar dega....
      //   // math: {age:{$gte: 40}}

      //   // select: 'email -_id',  // select ka frist variable include and secound variable exclude(exclude ka matlab Id nhi chahiye..  hamko only name chahiye..)..
      //   select: ['name', 'email'], // multiple selected value only print karne ke ham keys ko array me pass karte hai....
      //   options: {
      //     sort: { name: 1 }, // multiple data ko assending order me karne ke liye ham sort ka use karte hai...
      //     limit: 2  // maximum number of 2 user ke data ko set karne ke liye ham limit set karte hai...
      //   }
      // });

      // .populate({
      //   path: 'products',
      //   populate: {
      //     path: 'products',
      //     model: 'product',
      //     populate: {
      //       path: 'referal',
      //       model: 'referal',
      //     }
      //   }
      // })

      if (users?.length > 0) {
        res.send({
          success: true,
          message: useMessage.FINDALL_USER,
          user: users,
        });
      } else {
        res.send({
          success: false,
          message: useMessage.USER_DOES_NOT,
        });
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  specificUser: async (req, res) => {
    try {
      const email = req.params.email;
      const user = await Register.findOne({ email: email }).populate({
        path: 'referralId',
        select: 'pdfPath-_id',
      });
      if (user) {
        res.send({
          message: useMessage.FIND_ONE_USER,
          success: true,
          user_data: user,
        });
      } else {
        res.status(401).send({
          message: useMessage.USER_DOES_NOT,
          success: false,
        });
      }
    } catch (error) {
      res.status(500).send({ error: error.message });
    }
  },

  forgetPasswordApi: async (req, res) => {
    const { email } = req.body;
    try {
      if (email) {
        const findUser = await Register.findOne({ email: email });
        const token = jwt.sign(
          { email: findUser.email },
          process.env.PRIVATE_KEY,
          {
            expiresIn: '10m',
            algorithm: 'HS256',
          }
        );
        const userUpdate = await Register.updateOne(
          { email: email },
          { $set: { passwordResetToken: token } },
          { new: true }
        );

        if (userUpdate) {
          const transporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            auth: {
              user: process.env.EMAIL,
              pass: process.env.PASSWORD,
            },
          });
          const info = await transporter.sendMail({
            from: process.env.EMAIL,
            to: `${email}`,
            subject: 'resetPassword liNK ✔',
            text: `<b>Send email Pease check your email</b>`,
            html: ` please reset your password by clicking on this link <a href=${`http://localhost:3000/reset-password/${token}`}> Click here  <a>and this  link valid for 10 minute.`,
          });

          res.send({
            message: useMessage.CHECK_EMAIL,
            success: true,
            passwordResetToken: token,
          });
        }
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  resetPassword: async (req, res) => {
    const { passwordResetToken } = req.params;
    const { password, cpPassword } = req.body;
    try {
      if (passwordResetToken) {
        const findUser = await Register.findOne({
          passwordResetToken: passwordResetToken,
        });
        if (password === cpPassword) {
          const hashPassword = await bcrypt.hash(password, 10);
          const updatePassword = await Register.updateOne(
            { passwordResetToken: passwordResetToken },
            { $set: { password: hashPassword } },
            { new: true }
          );
          if (updatePassword) {
            res.send({
              success: true,
              message: useMessage.PASSWORD_CHANGE,
            });

            const transporter = nodemailer.createTransport({
              host: 'smtp.gmail.com',
              port: 465,
              secure: true,
              auth: {
                user: process.env.EMAIL,
                pass: process.env.PASSWORD,
              },
            });
            const info = await transporter.sendMail({
              from: process.env.EMAIL,
              to: `${findUser.email}`,
              subject: 'password changed ✔',
              text: `<b>Send email Pease check your email</b>`,
              html: ` your password is successfully change, your new password:  ${cpPassword} `,
            });
          }
        } else {
          res.status(401).json({
            message: useMessage.PASSWORD_CONFIRMPASSWORD,
            success: false,
          });
        }
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },



};
