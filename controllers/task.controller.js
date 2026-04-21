const TaskModel = require('../models/task.model');
const EmployeeModel = require('../models/employee.model');

const getPagination = (q) => {
  const page   = Math.max(1, parseInt(q.page)  || 1);
  const limit  = Math.min(100, parseInt(q.limit) || 20);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

const taskController = {
  // GET /api/tasks  — employee sees own tasks, admin sees all
  getAll: async (req, res) => {
    try {
      const { page, limit, offset } = getPagination(req.query);

      const assigned_to = req.user.role === 'admin'
        ? req.query.assigned_to
        : req.user.id;

      const result = await TaskModel.findAll({
        assigned_to,
        assigned_by: req.query.assigned_by,
        status:      req.query.status,
        priority:    req.query.priority,
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: result,
        pagination: { page, limit, totalPages: Math.ceil(result.total / limit) },
      });
    } catch (err) {
      console.error('Task getAll error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/tasks/:id
  getOne: async (req, res) => {
    try {
      const task = await TaskModel.findById(req.params.id);
      if (!task)
        return res.status(404).json({ success: false, message: 'Task not found' });

      // Employee can only see tasks assigned to them
      if (req.user.role !== 'admin' && task.assigned_to !== req.user.id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      return res.json({ success: true, data: { task } });
    } catch (err) {
      console.error('Task getOne error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/tasks  — admin only
  create: async (req, res) => {
    try {
      const { title, description, assigned_to, priority, due_date } = req.body;

      // Verify assignee exists
      const assignee = await EmployeeModel.findById(assigned_to);
      if (!assignee)
        return res.status(404).json({ success: false, message: 'Assigned employee not found' });

      const task = await TaskModel.create({
        title,
        description,
        assigned_to,
        assigned_by:   req.user.id,
        assignee_name: assignee.full_name,
        priority,
        due_date,
      });

      return res.status(201).json({ success: true, message: 'Task created', data: { task } });
    } catch (err) {
      console.error('Task create error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/tasks/:id  — admin: any field | employee: only status
  update: async (req, res) => {
    try {
      const task = await TaskModel.findById(req.params.id);
      if (!task)
        return res.status(404).json({ success: false, message: 'Task not found' });

      if (req.user.role !== 'admin' && task.assigned_to !== req.user.id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      // Employee can only update status
      const updateData = req.user.role === 'admin'
        ? req.body
        : { status: req.body.status };

      const updated = await TaskModel.update(task.id, updateData);
      return res.json({ success: true, message: 'Task updated', data: { task: updated } });
    } catch (err) {
      console.error('Task update error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // DELETE /api/tasks/:id  — admin only
  delete: async (req, res) => {
    try {
      const result = await TaskModel.delete(req.params.id);
      if (!result)
        return res.status(404).json({ success: false, message: 'Task not found' });

      return res.json({ success: true, message: 'Task deleted' });
    } catch (err) {
      console.error('Task delete error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = taskController;
