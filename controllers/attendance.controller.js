const AttendanceModel = require('../models/attendance.model');

const getPagination = (q) => {
  const page   = Math.max(1, parseInt(q.page)  || 1);
  const limit  = Math.min(100, parseInt(q.limit) || 31);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

const today = () => new Date().toISOString().split('T')[0];

const calcHours = (checkIn, checkOut) => {
  const diff = new Date(checkOut) - new Date(checkIn);
  return Math.round((diff / 3600000) * 100) / 100; // to 2 decimal places
};

const attendanceController = {
  // POST /api/attendance/checkin  — geo-restricted
  checkIn: async (req, res) => {
    try {
      const date = today();
      const existing = await AttendanceModel.findByEmployeeAndDate(req.user.id, date);

      if (existing)
        return res.status(400).json({ success: false, message: 'Already checked in today' });

      const record = await AttendanceModel.checkIn({
        employee_id:   req.user.id,
        employee_name: req.user.full_name,
        date,
        check_in_time: new Date(),
        lat: req.geo.latitude,
        lng: req.geo.longitude,
      });

      return res.status(201).json({
        success: true,
        message: 'Checked in successfully',
        data: { record },
      });
    } catch (err) {
      console.error('Check-in error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/attendance/checkout  — geo-restricted
  checkOut: async (req, res) => {
    try {
      const date = today();
      const record = await AttendanceModel.findByEmployeeAndDate(req.user.id, date);

      if (!record)
        return res.status(400).json({ success: false, message: 'No check-in found for today' });

      if (record.check_out_time)
        return res.status(400).json({ success: false, message: 'Already checked out today' });

      const now = new Date();
      const working_hours = calcHours(record.check_in_time, now);

      const updated = await AttendanceModel.checkOut({
        id:             record.id,
        check_out_time: now,
        working_hours,
        lat: req.geo.latitude,
        lng: req.geo.longitude,
      });

      return res.json({
        success: true,
        message: 'Checked out successfully',
        data: { record: updated },
      });
    } catch (err) {
      console.error('Check-out error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/attendance/today  — employee sees own, admin sees all
  getToday: async (req, res) => {
    try {
      const date = today();

      if (req.user.role === 'admin') {
        const records = await AttendanceModel.getDailyReport(date);
        return res.json({ success: true, data: { date, records } });
      }

      const record = await AttendanceModel.findByEmployeeAndDate(req.user.id, date);
      return res.json({ success: true, data: { date, record: record || null } });
    } catch (err) {
      console.error('Get today error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/attendance  — list with filters
  getAll: async (req, res) => {
    try {
      const { page, limit, offset } = getPagination(req.query);

      // Employee can only see own records
      const employee_id = req.user.role === 'admin'
        ? req.query.employee_id
        : req.user.id;

      const result = await AttendanceModel.findAll({
        employee_id,
        from_date: req.query.from_date,
        to_date:   req.query.to_date,
        status:    req.query.status,
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: result,
        pagination: { page, limit, totalPages: Math.ceil(result.total / limit) },
      });
    } catch (err) {
      console.error('Get attendance error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/attendance/summary  — attendance report card
  getSummary: async (req, res) => {
    try {
      const employee_id = req.user.role === 'admin' && req.query.employee_id
        ? req.query.employee_id
        : req.user.id;

      // Default to current month
      const now = new Date();
      const from_date = req.query.from_date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2,'0')}-01`;
      const to_date   = req.query.to_date   || now.toISOString().split('T')[0];

      const summary = await AttendanceModel.getSummary(employee_id, from_date, to_date);
      return res.json({ success: true, data: { summary, from_date, to_date } });
    } catch (err) {
      console.error('Get summary error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PATCH /api/attendance/:id/status  (admin only — mark absent / half-day / leave)
  updateStatus: async (req, res) => {
    try {
      const { status } = req.body;
      const record = await AttendanceModel.updateStatus(req.params.id, status);
      if (!record)
        return res.status(404).json({ success: false, message: 'Record not found' });

      return res.json({ success: true, message: 'Status updated', data: { record } });
    } catch (err) {
      console.error('Update status error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = attendanceController;
