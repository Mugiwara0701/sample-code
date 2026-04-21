const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const EmployeeModel = require('../models/employee.model');

const authController = {
  // POST /api/auth/login
  login: async (req, res) => {
    try {
      const { username, password } = req.body;

      const employee = await EmployeeModel.findByLogin(username);
      if (!employee)
        return res.status(401).json({ success: false, message: 'Invalid credentials' });

      const isMatch = await bcrypt.compare(password, employee.password_hash);
      if (!isMatch)
        return res.status(401).json({ success: false, message: 'Invalid credentials' });

      const payload = { id: employee.id, role: employee.role };
      const token = jwt.sign(payload, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '8h',
      });

      // Don't send password hash
      const { password_hash, refresh_token, ...safeUser } = employee;

      return res.json({
        success: true,
        message: 'Login successful',
        data: { token, employee: safeUser },
      });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/auth/me
  me: async (req, res) => {
    try {
      const employee = await EmployeeModel.findById(req.user.id);
      if (!employee)
        return res.status(404).json({ success: false, message: 'User not found' });

      return res.json({ success: true, data: { employee } });
    } catch (err) {
      console.error('Me error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/auth/change-password
  changePassword: async (req, res) => {
    try {
      const { current_password, new_password } = req.body;

      const employee = await EmployeeModel.findByLogin(req.user.username);
      const isMatch = await bcrypt.compare(current_password, employee.password_hash);
      if (!isMatch)
        return res.status(400).json({ success: false, message: 'Current password is incorrect' });

      const hash = await bcrypt.hash(new_password, 10);
      await EmployeeModel.updatePassword(req.user.id, hash);

      return res.json({ success: true, message: 'Password updated successfully' });
    } catch (err) {
      console.error('Change password error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = authController;
