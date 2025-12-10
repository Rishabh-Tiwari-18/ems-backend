-- Create database
CREATE DATABASE IF NOT EXISTS employee_management;
USE employee_management;

-- ===========================================================
-- ROLES TABLE
-- ===========================================================
CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_role_name (role_name)
);

-- Default roles
INSERT INTO roles (role_name, description) VALUES
('Manager', 'Manages team and projects'),
('Developer', 'Software development'),
('Designer', 'UI/UX design'),
('HR', 'Human resources management'),
('Accountant', 'Financial management')
ON DUPLICATE KEY UPDATE role_name = role_name;

-- ===========================================================
-- EMPLOYEES TABLE
-- ===========================================================
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  emp_id VARCHAR(50) NOT NULL UNIQUE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  mobile_no VARCHAR(20),
  dob DATE,
  role_id INT,
  salary DECIMAL(10,2) CHECK (salary >= 0),
  date_of_joining DATE,
  profile_photo VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL,
  INDEX idx_role_id (role_id),
  INDEX idx_email (email),
  INDEX idx_emp_uid (emp_id)
);

-- ===========================================================
-- USERS TABLE (LOGIN)
-- ===========================================================
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  user_type ENUM('admin', 'employee') NOT NULL,
  emp_id VARCHAR(50) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (emp_id) REFERENCES employees(emp_id) ON DELETE SET NULL,
  INDEX idx_user_type (user_type)
);

-- ===========================================================
-- PAYROLL TABLE
-- ===========================================================
CREATE TABLE IF NOT EXISTS payroll (
  id INT AUTO_INCREMENT PRIMARY KEY,
  emp_id VARCHAR(50) NOT NULL,
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  base_salary DECIMAL(10,2) NOT NULL CHECK (base_salary >= 0),
  allowances DECIMAL(10,2) DEFAULT 0 CHECK (allowances >= 0),
  deductions DECIMAL(10,2) DEFAULT 0 CHECK (deductions >= 0),
  net_salary DECIMAL(10,2) NOT NULL CHECK (net_salary >= 0),
  status ENUM('pending', 'paid', 'cancelled') DEFAULT 'pending',
  payment_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (emp_id) REFERENCES employees(emp_id) ON DELETE CASCADE,
  UNIQUE KEY unique_payroll_record (emp_id, month, year),
  INDEX idx_pay_emp (emp_id),
  INDEX idx_pay_ym (year, month),
  INDEX idx_pay_status (status)
);