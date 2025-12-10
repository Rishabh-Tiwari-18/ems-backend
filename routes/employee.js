const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticateToken, requireEmployee } = require('../middleware/auth');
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
router.use(requireEmployee);

// Get employee details
router.get('/profile', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const empId = req.user.emp_id;

    const [employees] = await db.execute(`
      SELECT e.*, r.role_name, r.description as role_description
      FROM employees e
      LEFT JOIN roles r ON e.role_id = r.id
      WHERE e.emp_id = ?
    `, [empId]);

    if (employees.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(employees[0]);
  } catch (error) {
    console.error('Error fetching employee profile:', error);
    res.status(500).json({ error: 'Error fetching employee profile' });
  }
});

// Get employee payroll records
router.get('/payroll', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const empId = req.user.emp_id;

    const [payrolls] = await db.execute(`
      SELECT * FROM payroll
      WHERE emp_id = ?
      ORDER BY year DESC, month DESC
    `, [empId]);

    res.json(payrolls);
  } catch (error) {
    console.error('Error fetching payroll:', error);
    res.status(500).json({ error: 'Error fetching payroll records' });
  }
});

// Upload profile photo
router.put('/profile/photo', upload.single('profile_photo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const db = req.app.locals.db;
    const empId = req.user.emp_id;

    // Get current employee data
    const [employees] = await db.execute('SELECT profile_photo FROM employees WHERE emp_id = ?', [empId]);
    
    if (employees.length === 0) {
      // Delete uploaded file if employee not found
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Delete old photo if exists
    if (employees[0].profile_photo) {
      const oldPhotoPath = path.join(__dirname, '..', employees[0].profile_photo);
      if (fs.existsSync(oldPhotoPath)) {
        fs.unlinkSync(oldPhotoPath);
      }
    }

    // Update profile photo
    const profile_photo = `/uploads/profiles/${req.file.filename}`;
    await db.execute('UPDATE employees SET profile_photo = ? WHERE emp_id = ?', [profile_photo, empId]);

    res.json({ message: 'Profile photo updated successfully', profile_photo });
  } catch (error) {
    console.error('Error updating profile photo:', error);
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'Error updating profile photo' });
  }
});

module.exports = router;

