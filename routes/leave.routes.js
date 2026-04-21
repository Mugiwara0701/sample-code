const router = require('express').Router();
const { body } = require('express-validator');
const leaveController = require('../controllers/leave.controller');
const { authenticate, adminOnly } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(authenticate);

// GET /api/leaves
router.get('/', leaveController.getAll);

// GET /api/leaves/balance  — leave days remaining
router.get('/balance', leaveController.getBalance);

// GET /api/leaves/:id
router.get('/:id', leaveController.getOne);

// POST /api/leaves  — employee applies
router.post(
  '/',
  [
    body('leave_type').isIn(['casual', 'sick', 'earned', 'unpaid', 'other']).withMessage('Invalid leave type'),
    body('from_date').isDate().withMessage('Valid from_date required'),
    body('to_date').isDate().withMessage('Valid to_date required'),
    body('reason').notEmpty().withMessage('Reason is required'),
  ],
  validate,
  leaveController.apply
);

// PATCH /api/leaves/:id/review  — admin approves or rejects
router.patch(
  '/:id/review',
  adminOnly,
  [body('status').isIn(['approved', 'rejected']).withMessage('Status must be approved or rejected')],
  validate,
  leaveController.review
);

// PATCH /api/leaves/:id/cancel  — employee cancels own pending leave
router.patch('/:id/cancel', leaveController.cancel);

module.exports = router;
