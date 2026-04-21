const LeaveModel = require('../models/leave.model');

const getPagination = (q) => {
  const page   = Math.max(1, parseInt(q.page)  || 1);
  const limit  = Math.min(100, parseInt(q.limit) || 20);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

// Business days between two dates (excludes weekends — not holidays, keep it simple)
const countDays = (from, to) => {
  let count = 0;
  const cur = new Date(from);
  const end = new Date(to);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
};

const leaveController = {
  // GET /api/leaves  — employee sees own, admin sees all (with status filter)
  getAll: async (req, res) => {
    try {
      const { page, limit, offset } = getPagination(req.query);

      const employee_id = req.user.role === 'admin'
        ? req.query.employee_id
        : req.user.id;

      const result = await LeaveModel.findAll({
        employee_id,
        status:    req.query.status,
        from_date: req.query.from_date,
        to_date:   req.query.to_date,
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: result,
        pagination: { page, limit, totalPages: Math.ceil(result.total / limit) },
      });
    } catch (err) {
      console.error('Leave getAll error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/leaves/:id
  getOne: async (req, res) => {
    try {
      const leave = await LeaveModel.findById(req.params.id);
      if (!leave)
        return res.status(404).json({ success: false, message: 'Leave not found' });

      if (req.user.role !== 'admin' && leave.employee_id !== req.user.id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      return res.json({ success: true, data: { leave } });
    } catch (err) {
      console.error('Leave getOne error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/leaves/balance  — how many leave days left this year
  getBalance: async (req, res) => {
    try {
      const employee_id = req.user.role === 'admin' && req.query.employee_id
        ? req.query.employee_id
        : req.user.id;

      const year = req.query.year ? parseInt(req.query.year) : new Date().getFullYear();
      const ANNUAL_LEAVE_DAYS = 18; // configurable — move to env if needed

      const used = await LeaveModel.getApprovedDays(employee_id, year);
      const remaining = Math.max(0, ANNUAL_LEAVE_DAYS - used);

      return res.json({
        success: true,
        data: { year, total: ANNUAL_LEAVE_DAYS, used, remaining },
      });
    } catch (err) {
      console.error('Leave balance error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/leaves  — employee applies for leave
  apply: async (req, res) => {
    try {
      const { leave_type, from_date, to_date, reason } = req.body;

      const fromD = new Date(from_date);
      const toD   = new Date(to_date);

      if (toD < fromD)
        return res.status(400).json({ success: false, message: 'to_date must be on or after from_date' });

      if (fromD < new Date(new Date().toDateString()))
        return res.status(400).json({ success: false, message: 'Cannot apply for past dates' });

      const total_days = countDays(fromD, toD);

      const leave = await LeaveModel.create({
        employee_id:   req.user.id,
        employee_name: req.user.full_name,
        leave_type,
        from_date,
        to_date,
        total_days,
        reason,
      });

      return res.status(201).json({ success: true, message: 'Leave application submitted', data: { leave } });
    } catch (err) {
      console.error('Leave apply error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PATCH /api/leaves/:id/review  — admin approves or rejects
  review: async (req, res) => {
    try {
      const { status, review_comment } = req.body;

      if (!['approved', 'rejected'].includes(status))
        return res.status(400).json({ success: false, message: 'Status must be approved or rejected' });

      const leave = await LeaveModel.review({
        id:             req.params.id,
        status,
        reviewed_by:    req.user.id,
        review_comment,
      });

      if (!leave)
        return res.status(404).json({ success: false, message: 'Leave not found or already reviewed' });

      return res.json({ success: true, message: `Leave ${status}`, data: { leave } });
    } catch (err) {
      console.error('Leave review error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PATCH /api/leaves/:id/cancel  — employee cancels own pending leave
  cancel: async (req, res) => {
    try {
      const leave = await LeaveModel.cancel(req.params.id, req.user.id);
      if (!leave)
        return res.status(404).json({ success: false, message: 'Leave not found or cannot be cancelled' });

      return res.json({ success: true, message: 'Leave cancelled', data: { leave } });
    } catch (err) {
      console.error('Leave cancel error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = leaveController;
