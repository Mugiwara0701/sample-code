const DSRModel = require('../models/dsr.model');

const getPagination = (q) => {
  const page   = Math.max(1, parseInt(q.page)  || 1);
  const limit  = Math.min(100, parseInt(q.limit) || 20);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

// ISO week number helper
const getWeekNumber = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
};

const dsrController = {
  // GET /api/dsr  — employee sees own, admin sees all
  getAll: async (req, res) => {
    try {
      const { page, limit, offset } = getPagination(req.query);

      const employee_id = req.user.role === 'admin'
        ? req.query.employee_id
        : req.user.id;

      const result = await DSRModel.findAll({
        employee_id,
        from_date:   req.query.from_date,
        to_date:     req.query.to_date,
        week_number: req.query.week_number ? parseInt(req.query.week_number) : undefined,
        year:        req.query.year        ? parseInt(req.query.year)        : undefined,
        limit,
        offset,
      });

      return res.json({
        success: true,
        data: result,
        pagination: { page, limit, totalPages: Math.ceil(result.total / limit) },
      });
    } catch (err) {
      console.error('DSR getAll error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/dsr/:id
  getOne: async (req, res) => {
    try {
      const dsr = await DSRModel.findById(req.params.id);
      if (!dsr)
        return res.status(404).json({ success: false, message: 'DSR not found' });

      // Employee can only see own DSR
      if (req.user.role !== 'admin' && dsr.employee_id !== req.user.id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      return res.json({ success: true, data: { dsr } });
    } catch (err) {
      console.error('DSR getOne error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // GET /api/dsr/date/:date  — get own DSR for a specific date
  getByDate: async (req, res) => {
    try {
      const employee_id = req.user.role === 'admin' && req.query.employee_id
        ? req.query.employee_id
        : req.user.id;

      const dsr = await DSRModel.findByEmployeeAndDate(employee_id, req.params.date);
      return res.json({ success: true, data: { dsr: dsr || null } });
    } catch (err) {
      console.error('DSR getByDate error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/dsr  — geo-restricted
  create: async (req, res) => {
    try {
      const { date, entries } = req.body;

      // Validate entries array
      if (!Array.isArray(entries) || entries.length === 0)
        return res.status(400).json({ success: false, message: 'At least one DSR entry is required' });

      // Validate each entry has required fields
      for (const [i, entry] of entries.entries()) {
        if (!entry.project || !entry.task || !entry.hours)
          return res.status(400).json({
            success: false,
            message: `Entry ${i + 1} is missing required fields (project, task, hours)`,
          });
        if (entry.hours <= 0 || entry.hours > 24)
          return res.status(400).json({
            success: false,
            message: `Entry ${i + 1}: hours must be between 0 and 24`,
          });
      }

      const dsrDate   = new Date(date);
      const week_number = getWeekNumber(dsrDate);
      const year        = dsrDate.getFullYear();

      // Lock all past-week DSRs before checking current
      await DSRModel.lockPreviousWeeks(week_number, year);

      // Check if a DSR already exists for this date
      const existing = await DSRModel.findByEmployeeAndDate(req.user.id, date);
      if (existing) {
        if (existing.is_locked)
          return res.status(403).json({ success: false, message: 'DSR for this date is locked (previous week)' });
        return res.status(409).json({ success: false, message: 'DSR already submitted for this date. Use PUT to update.' });
      }

      const total_hours = entries.reduce((sum, e) => sum + parseFloat(e.hours), 0);

      const dsr = await DSRModel.create({
        employee_id:   req.user.id,
        employee_name: req.user.full_name,
        date,
        week_number,
        year,
        entries,
        total_hours:   Math.round(total_hours * 100) / 100,
        lat: req.geo.latitude,
        lng: req.geo.longitude,
      });

      return res.status(201).json({ success: true, message: 'DSR submitted successfully', data: { dsr } });
    } catch (err) {
      console.error('DSR create error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/dsr/:id  — geo-restricted, only current week
  update: async (req, res) => {
    try {
      const { entries } = req.body;

      const dsr = await DSRModel.findById(req.params.id);
      if (!dsr)
        return res.status(404).json({ success: false, message: 'DSR not found' });

      if (req.user.role !== 'admin' && dsr.employee_id !== req.user.id)
        return res.status(403).json({ success: false, message: 'Access denied' });

      if (dsr.is_locked)
        return res.status(403).json({ success: false, message: 'This DSR is locked and cannot be edited' });

      if (!Array.isArray(entries) || entries.length === 0)
        return res.status(400).json({ success: false, message: 'At least one entry is required' });

      const total_hours = entries.reduce((sum, e) => sum + parseFloat(e.hours), 0);

      const updated = await DSRModel.update(dsr.id, {
        entries,
        total_hours: Math.round(total_hours * 100) / 100,
      });

      if (!updated)
        return res.status(403).json({ success: false, message: 'DSR is locked and cannot be updated' });

      return res.json({ success: true, message: 'DSR updated successfully', data: { dsr: updated } });
    } catch (err) {
      console.error('DSR update error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = dsrController;
