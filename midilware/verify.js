// const jwt = require('jsonwebtoken');

// const verify = async (req, res, next)=>{
//     const token = req.headers.authorization;
//     if(token){
//         jwt.verify(token, process.env.PRIVATE_KEY,async function(err, decode){
//             if(err){
//                 res.status(401).json({message: 'Token is not valid', success: false})
//             }else{
//                 req.user=decode;
//                 next();
//             }
//         })
//     }else{
//         res.status(401).json({message: 'Token not found', success: false})
//     }
// };

// module.exports=verify;

const jwt = require('jsonwebtoken');
const verify = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authorization token not found or malformed', success: false });
  }

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];

    jwt.verify(token, process.env.PRIVATE_KEY, async (err, decoded) => {
      if (err) {
        return res.status(401).json({ message: 'Token is not valid', success: false });
      } else {
        req.user = decoded;
        if (!decoded.user_id_pk) {
          console.error("JWT payload missing 'user_id_pk':", decoded);
          return res.status(401).json({ message: 'Token payload missing user_id_pk', success: false });
        }
        req.user = decoded;
        next();
      }
    });
  } else {
    console.error('JWT Verification Error:', err.message);
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired', success: false });
    }
    return res.status(401).json({ message: 'Token is not valid', success: false });
  }
    
};

module.exports = verify;
