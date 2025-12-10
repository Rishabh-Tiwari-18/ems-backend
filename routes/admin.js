const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/profiles';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  }
});

// Apply authentication middleware to all routes
router.use(authenticateToken);
router.use(requireAdmin);

// Get all employees
router.get('/employees', async (req, res) => {
  try {
    const db = req.app.locals.db;
    console.log('Fetching employees...');
    const [employees] = await db.execute(`
      SELECT e.*, r.role_name, r.description as role_description
      FROM employees e
      LEFT JOIN roles r ON e.role_id = r.id
      ORDER BY e.created_at DESC
    `);
    console.log(`Found ${employees.length} employees`);
    res.json(employees);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ error: error.message || 'Error fetching employees' });
  }
});

// Get single employee
router.get('/employees/:empId', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const [employees] = await db.execute(`
      SELECT e.*, r.role_name, r.description as role_description
      FROM employees e
      LEFT JOIN roles r ON e.role_id = r.id
      WHERE e.emp_id = ?
    `, [req.params.empId]);
    
    if (employees.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employees[0]);
  } catch (error) {
    console.error('Error fetching employee:', error);
    res.status(500).json({ error: 'Error fetching employee' });
  }
});

// Create employee
router.post('/employees', upload.single('profile_photo'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const {
      emp_id,
      first_name,
      last_name,
      email,
      mobile_no,
      dob,
      role_id,
      salary,
      date_of_joining,
      password
    } = req.body;

    console.log('Received employee data:', { emp_id, first_name, last_name, email, hasPassword: !!password });

    // Validate required fields
    if (!emp_id || !first_name || !last_name || !email || !password) {
      const missing = [];
      if (!emp_id) missing.push('Employee ID');
      if (!first_name) missing.push('First Name');
      if (!last_name) missing.push('Last Name');
      if (!email) missing.push('Email');
      if (!password) missing.push('Password');
      return res.status(400).json({ error: `Required fields are missing: ${missing.join(', ')}` });
    }

    // Check if emp_id or email already exists
    const [existing] = await db.execute(
      'SELECT * FROM employees WHERE emp_id = ? OR email = ?',
      [emp_id, email]
    );

    if (existing.length > 0) {
      const conflict = existing[0].emp_id === emp_id ? 'Employee ID' : 'Email';
      return res.status(400).json({ error: `${conflict} already exists` });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Handle profile photo
    const profile_photo = req.file ? `/uploads/profiles/${req.file.filename}` : null;

    // Convert empty strings to null for optional fields
    const cleanRoleId = role_id && role_id.trim() !== '' ? role_id : null;
    const cleanSalary = salary && salary.trim() !== '' ? parseFloat(salary) : null;
    const cleanMobileNo = mobile_no && mobile_no.trim() !== '' ? mobile_no : null;
    const cleanDob = dob && dob.trim() !== '' ? dob : null;
    const cleanDateOfJoining = date_of_joining && date_of_joining.trim() !== '' ? date_of_joining : null;

    // Insert employee
    await db.execute(`
      INSERT INTO employees (emp_id, first_name, last_name, email, mobile_no, dob, role_id, salary, date_of_joining, profile_photo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [emp_id, first_name, last_name, email, cleanMobileNo, cleanDob, cleanRoleId, cleanSalary, cleanDateOfJoining, profile_photo]);

    // Create user account
    await db.execute(`
      INSERT INTO users (email, password, user_type, emp_id)
      VALUES (?, ?, ?, ?)
    `, [email, hashedPassword, 'employee', emp_id]);

    res.status(201).json({ message: 'Employee created successfully' });
  } catch (error) {
    console.error('Error creating employee:', error);
    const errorMessage = error.code === 'ER_DUP_ENTRY' 
      ? 'Employee ID or email already exists' 
      : error.message || 'Error creating employee';
    res.status(500).json({ error: errorMessage });
  }
});

// Update employee
router.put('/employees/:empId', upload.single('profile_photo'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const {
      first_name,
      last_name,
      email,
      mobile_no,
      dob,
      role_id,
      salary,
      date_of_joining
    } = req.body;

    const empId = req.params.empId;

    // Check if employee exists
    const [employees] = await db.execute('SELECT * FROM employees WHERE emp_id = ?', [empId]);
    if (employees.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const employee = employees[0];

    // Handle profile photo
    let profile_photo = employee.profile_photo;
    if (req.file) {
      // Delete old photo if exists
      if (employee.profile_photo) {
        const oldPhotoPath = path.join(__dirname, '..', employee.profile_photo);
        if (fs.existsSync(oldPhotoPath)) {
          fs.unlinkSync(oldPhotoPath);
        }
      }
      profile_photo = `/uploads/profiles/${req.file.filename}`;
    }

    // Update employee
    await db.execute(`
      UPDATE employees 
      SET first_name = ?, last_name = ?, email = ?, mobile_no = ?, dob = ?, 
          role_id = ?, salary = ?, date_of_joining = ?, profile_photo = ?
      WHERE emp_id = ?
    `, [first_name, last_name, email, mobile_no || null, dob || null, role_id || null, salary || null, date_of_joining || null, profile_photo, empId]);

    // Update user email if changed
    if (email !== employee.email) {
      await db.execute('UPDATE users SET email = ? WHERE emp_id = ?', [email, empId]);
    }

    res.json({ message: 'Employee updated successfully' });
  } catch (error) {
    console.error('Error updating employee:', error);
    res.status(500).json({ error: 'Error updating employee' });
  }
});

// Delete employee
router.delete('/employees/:empId', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const empId = req.params.empId;

    // Get employee to delete profile photo
    const [employees] = await db.execute('SELECT profile_photo FROM employees WHERE emp_id = ?', [empId]);
    
    if (employees.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Delete profile photo if exists
    if (employees[0].profile_photo) {
      const photoPath = path.join(__dirname, '..', employees[0].profile_photo);
      if (fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
    }

    // Delete employee (cascade will delete user and payroll records)
    await db.execute('DELETE FROM employees WHERE emp_id = ?', [empId]);

    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({ error: 'Error deleting employee' });
  }
});

// Roles Management
// Get all roles
router.get('/roles', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const [roles] = await db.execute('SELECT * FROM roles ORDER BY role_name');
    res.json(roles);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Error fetching roles' });
  }
});

// Create role
router.post('/roles', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { role_name, description } = req.body;

    if (!role_name) {
      return res.status(400).json({ error: 'Role name is required' });
    }

    const [result] = await db.execute(
      'INSERT INTO roles (role_name, description) VALUES (?, ?)',
      [role_name, description || null]
    );

    res.status(201).json({ message: 'Role created successfully', id: result.insertId });
  } catch (error) {
    console.error('Error creating role:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Role name already exists' });
    }
    res.status(500).json({ error: 'Error creating role' });
  }
});

// Update role
router.put('/roles/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { role_name, description } = req.body;

    if (!role_name) {
      return res.status(400).json({ error: 'Role name is required' });
    }

    await db.execute(
      'UPDATE roles SET role_name = ?, description = ? WHERE id = ?',
      [role_name, description || null, req.params.id]
    );

    res.json({ message: 'Role updated successfully' });
  } catch (error) {
    console.error('Error updating role:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Role name already exists' });
    }
    res.status(500).json({ error: 'Error updating role' });
  }
});

// Delete role
router.delete('/roles/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    await db.execute('DELETE FROM roles WHERE id = ?', [req.params.id]);
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ error: 'Error deleting role' });
  }
});

// Payroll Management
// Get all payroll records
router.get('/payroll', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const [payrolls] = await db.execute(`
      SELECT p.*, e.first_name, e.last_name, e.emp_id
      FROM payroll p
      JOIN employees e ON p.emp_id = e.emp_id
      ORDER BY p.year DESC, p.month DESC
    `);
    res.json(payrolls);
  } catch (error) {
    console.error('Error fetching payroll:', error);
    res.status(500).json({ error: 'Error fetching payroll records' });
  }
});

// Get payroll for specific employee
router.get('/payroll/employee/:empId', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const [payrolls] = await db.execute(`
      SELECT p.*, e.first_name, e.last_name
      FROM payroll p
      JOIN employees e ON p.emp_id = e.emp_id
      WHERE p.emp_id = ?
      ORDER BY p.year DESC, p.month DESC
    `, [req.params.empId]);
    res.json(payrolls);
  } catch (error) {
    console.error('Error fetching employee payroll:', error);
    res.status(500).json({ error: 'Error fetching employee payroll' });
  }
});

// Create payroll record
router.post('/payroll', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { emp_id, month, year, base_salary, allowances, deductions } = req.body;

    if (!emp_id || !month || !year || base_salary === undefined) {
      return res.status(400).json({ error: 'Required fields are missing' });
    }

    // Check if employee exists
    const [employees] = await db.execute('SELECT * FROM employees WHERE emp_id = ?', [emp_id]);
    if (employees.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Calculate net salary
    const net_salary = parseFloat(base_salary) + parseFloat(allowances || 0) - parseFloat(deductions || 0);

    const [result] = await db.execute(`
      INSERT INTO payroll (emp_id, month, year, base_salary, allowances, deductions, net_salary, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `, [emp_id, month, year, base_salary, allowances || 0, deductions || 0, net_salary]);

    res.status(201).json({ message: 'Payroll record created successfully', id: result.insertId });
  } catch (error) {
    console.error('Error creating payroll:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Payroll record for this month already exists' });
    }
    res.status(500).json({ error: 'Error creating payroll record' });
  }
});

// Update payroll record
router.put('/payroll/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const { month, year, base_salary, allowances, deductions, status, payment_date } = req.body;

    // Calculate net salary
    const net_salary = parseFloat(base_salary || 0) + parseFloat(allowances || 0) - parseFloat(deductions || 0);

    await db.execute(`
      UPDATE payroll 
      SET month = ?, year = ?, base_salary = ?, allowances = ?, deductions = ?, 
          net_salary = ?, status = ?, payment_date = ?
      WHERE id = ?
    `, [month, year, base_salary, allowances || 0, deductions || 0, net_salary, status, payment_date || null, req.params.id]);

    res.json({ message: 'Payroll record updated successfully' });
  } catch (error) {
    console.error('Error updating payroll:', error);
    res.status(500).json({ error: 'Error updating payroll record' });
  }
});

// Delete payroll record
router.delete('/payroll/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    await db.execute('DELETE FROM payroll WHERE id = ?', [req.params.id]);
    res.json({ message: 'Payroll record deleted successfully' });
  } catch (error) {
    console.error('Error deleting payroll:', error);
    res.status(500).json({ error: 'Error deleting payroll record' });
  }
});

module.exports = router;

