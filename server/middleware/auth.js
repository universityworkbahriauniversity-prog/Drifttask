const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
  console.log('Auth middleware called');
  
  const token = req.header('x-auth-token');
  console.log('Token received:', token ? 'Yes' : 'No');
  
  if (!token) {
    console.log('No token found');
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('Token verified, userId:', decoded.userId);
    req.user = decoded;
    next();  // ← This must work
  } catch (err) {
    console.log('Token verification failed:', err.message);
    res.status(401).json({ message: 'Token is not valid' });
  }
};