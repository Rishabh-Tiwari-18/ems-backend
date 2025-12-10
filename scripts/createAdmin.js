const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
require('dotenv').config();

async function createAdmin() {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'employee_management'
    });

    const email = 'admin@ems.com';
    const password = 'admin123';
    const hashedPassword = await bcrypt.hash(password, 10);

    // Check if admin already exists
    const [existing] = await connection.execute(
      'SELECT * FROM users WHERE email = ? AND user_type = ?',
      [email, 'admin']
    );

    if (existing.length > 0) {
      // Update existing admin password
      await connection.execute(
        'UPDATE users SET password = ? WHERE email = ? AND user_type = ?',
        [hashedPassword, email, 'admin']
      );
      console.log('Admin password updated successfully!');
    } else {
      // Create new admin
      await connection.execute(
        'INSERT INTO users (email, password, user_type) VALUES (?, ?, ?)',
        [email, hashedPassword, 'admin']
      );
      console.log('Admin user created successfully!');
    }

    console.log('\nAdmin Credentials:');
    console.log('Email:', email);
    console.log('Password:', password);
    console.log('\nPlease change the password after first login!');

    await connection.end();
  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();

