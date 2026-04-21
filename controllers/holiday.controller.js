const HolidayModel = require('../models/holiday.model');

const holidayController = {
  // GET /api/holidays  — public to all logged-in users
  getAll: async (req, res) => {
    try {
      const year = req.query.year ? parseInt(req.query.year) : null;
      const holidays = await HolidayModel.findAll(year);
      return res.json({ success: true, data: { holidays } });
    } catch (err) {
      console.error('Holiday getAll error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // POST /api/holidays  — admin only
  create: async (req, res) => {
    try {
      const { name, date, description } = req.body;

      const existing = await HolidayModel.findByDate(date);
      if (existing)
        return res.status(409).json({ success: false, message: 'A holiday already exists on this date' });

      const holiday = await HolidayModel.create({ name, date, description });
      return res.status(201).json({ success: true, message: 'Holiday added', data: { holiday } });
    } catch (err) {
      console.error('Holiday create error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // PUT /api/holidays/:id  — admin only
  update: async (req, res) => {
    try {
      const { name, date, description } = req.body;
      const holiday = await HolidayModel.update(req.params.id, { name, date, description });
      if (!holiday)
        return res.status(404).json({ success: false, message: 'Holiday not found' });

      return res.json({ success: true, message: 'Holiday updated', data: { holiday } });
    } catch (err) {
      if (err.code === '23505')
        return res.status(409).json({ success: false, message: 'Another holiday already exists on this date' });
      console.error('Holiday update error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },

  // DELETE /api/holidays/:id  — admin only
  delete: async (req, res) => {
    try {
      const result = await HolidayModel.delete(req.params.id);
      if (!result)
        return res.status(404).json({ success: false, message: 'Holiday not found' });

      return res.json({ success: true, message: 'Holiday deleted' });
    } catch (err) {
      console.error('Holiday delete error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  },
};

module.exports = holidayController;
