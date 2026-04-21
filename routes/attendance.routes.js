const router = require('express').Router();
const { body } = require('express-validator');
const attendanceController = require('../controllers/attendance.controller');
const { authenticate, adminOnly } = require('../middleware/auth');
const { requireOfficeLocation } = require('../middleware/geo');
const { validate } = require('../middleware/validate');

router.use(authenticate);

// GET /api/attendance  — list (admin: all, employee: own)
router.get('/', attendanceController.getAll);

// GET /api/attendance/today  — today's status
router.get('/today', attendanceController.getToday);

// GET /api/attendance/summary  — attendance report card
router.get('/summary', attendanceController.getSummary);

// POST /api/attendance/checkin  — geo-restricted
router.post(
  '/checkin',
  [
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  ],
  validate,
  requireOfficeLocation,
  attendanceController.checkIn
);

// POST /api/attendance/checkout  — geo-restricted
router.post(
  '/checkout',
  [
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  ],
  validate,
  requireOfficeLocation,
  attendanceController.checkOut
);

// PATCH /api/attendance/:id/status  — admin only (mark absent, half-day, etc.)
router.patch(
  '/:id/status',
  adminOnly,
  [body('status').isIn(['present', 'absent', 'half_day', 'on_leave']).withMessage('Invalid status')],
  validate,
  attendanceController.updateStatus
);

module.exports = router;
