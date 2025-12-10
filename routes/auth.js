const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password, userType } = req.body;
    const db = req.app.locals.db;

    console.log('Login attempt:', { email, userType, hasPassword: !!password });

    if (!email || !password || !userType) {
      return res.status(400).json({ error: 'Email, password, and user type are required' });
    }

    // Find user
    const [users] = await db.execute(
      'SELECT * FROM users WHERE email = ? AND user_type = ?',
      [email, userType]
    );

    console.log('Users found:', users.length);

    if (users.length === 0) {
      console.log('No user found with email:', email, 'and user_type:', userType);
      return res.status(401).json({ error: 'Invalid email or user type' });
    }

    const user = users[0];
    console.log('User found:', { id: user.id, email: user.email, user_type: user.user_type });

    // Check if password is hashed (starts with $2a$ or $2b$)
    const isPasswordHashed = user.password && (user.password.startsWith('$2a$') || user.password.startsWith('$2b$'));
    
    if (!isPasswordHashed) {
      console.error('Password is not hashed for user:', email);
      return res.status(500).json({ error: 'Password format error. Please contact administrator.' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password);
    console.log('Password valid:', isValidPassword);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Generate token
    const token = jwt.sign(
      { id: user.id, email: user.email, user_type: user.user_type, emp_id: user.emp_id },
      process.env.JWT_SECRET || 'your_jwt_secret_key_here',
      { expiresIn: '24h' }
    );

    console.log('Login successful for:', email);

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        user_type: user.user_type,
        emp_id: user.emp_id
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ error: error.message || 'Server error during login' });
  }
});

module.exports = router;

