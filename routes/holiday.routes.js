const router = require('express').Router();
const { body } = require('express-validator');
const holidayController = require('../controllers/holiday.controller');
const { authenticate, adminOnly } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(authenticate);

// GET /api/holidays  — all logged-in users
router.get('/', holidayController.getAll);

// POST /api/holidays  — admin only
router.post(
  '/',
  adminOnly,
  [
    body('name').notEmpty().withMessage('Holiday name is required'),
    body('date').isDate().withMessage('Valid date required (YYYY-MM-DD)'),
  ],
  validate,
  holidayController.create
);

// PUT /api/holidays/:id  — admin only
router.put(
  '/:id',
  adminOnly,
  [
    body('name').notEmpty().withMessage('Holiday name is required'),
    body('date').isDate().withMessage('Valid date required (YYYY-MM-DD)'),
  ],
  validate,
  holidayController.update
);

// DELETE /api/holidays/:id  — admin only
router.delete('/:id', adminOnly, holidayController.delete);

module.exports = router;
