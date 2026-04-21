const bcrypt = require('bcryptjs');
const EmployeeModel = require('../models/employee.model');

const getPagination = (q) => {
  const page   = Math.max(1, parseInt(q.page)  || 1);
  const limit  = Math.min(100, parseInt(q.limit) || 20);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

const employeeController = {
  // GET /api/employees  (admin: all | employee: own only)
  getAll: async (req, res) => {
    try {
      // Non-admin can only see their own record
      if (req.user.role !== 'admin') {
        const emp = await EmployeeModel.findById(req.user.id);
        return res.json({ success: true, data: { employees: [emp], total: 1 } });
      }

      const { page, limit, offset } = getPagination(req.query);
      const result = await EmployeeModel.findAll({
        search:      req.query.search,
        department:  req.query.department,
        role:        req.query.role,
        is_active:   req.query.is_active != null ? req.query.is_active === 'true' : undefined,
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: result,
        pagination: { page, limit, totalPages: Math.ceil(result.total / limit) },
      });
    } catch (err) {
      console.error('Get employees error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/employees/:id
  getOne: async (req, res) => {
    try {
      const { id } = req.params;

      // Employee can only fetch own profile
      if (req.user.role !== 'admin' && req.user.id !== id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      const employee = await EmployeeModel.findById(id);
      if (!employee)
        return res.status(404).json({ success: false, message: 'Employee not found' });

      return res.json({ success: true, data: { employee } });
    } catch (err) {
      console.error('Get employee error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/employees  (admin only)
  create: async (req, res) => {
    try {
      const {
        full_name, email, username, password, role,
        department, designation, phone, joining_date,
      } = req.body;

      const employee_code = await EmployeeModel.getNextCode();
      const password_hash = await bcrypt.hash(password, 10);

      const employee = await EmployeeModel.create({
        employee_code, full_name, email, username,
        password_hash, role, department, designation, phone, joining_date,
      });

      return res.status(201).json({
        success: true,
        message: 'Employee created successfully',
        data: { employee },
      });
    } catch (err) {
      if (err.code === '23505') {
        const field = err.detail?.includes('email') ? 'email' : 'username';
        return res.status(409).json({ success: false, message: `${field} already exists` });
      }
      console.error('Create employee error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/employees/:id  (admin: any field | employee: limited fields)
  update: async (req, res) => {
    try {
      const { id } = req.params;

      if (req.user.role !== 'admin' && req.user.id !== id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      // Employee can't change their own role or active status
      if (req.user.role !== 'admin') {
        delete req.body.role;
        delete req.body.is_active;
      }

      const employee = await EmployeeModel.update(id, req.body);
      if (!employee)
        return res.status(404).json({ success: false, message: 'Employee not found' });

      return res.json({ success: true, message: 'Updated successfully', data: { employee } });
    } catch (err) {
      console.error('Update employee error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // DELETE /api/employees/:id  — soft delete (admin only)
  delete: async (req, res) => {
    try {
      const { id } = req.params;
      if (id === req.user.id)
        return res.status(400).json({ success: false, message: 'Cannot deactivate your own account' });

      const result = await EmployeeModel.delete(id);
      if (!result)
        return res.status(404).json({ success: false, message: 'Employee not found' });

      return res.json({ success: true, message: 'Employee deactivated' });
    } catch (err) {
      console.error('Delete employee error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/employees/:id/reset-password (admin only)
  resetPassword: async (req, res) => {
    try {
      const { new_password } = req.body;
      const hash = await bcrypt.hash(new_password, 10);
      await EmployeeModel.updatePassword(req.params.id, hash);
      return res.json({ success: true, message: 'Password reset successfully' });
    } catch (err) {
      console.error('Reset password error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = employeeController;
