const router = require('express').Router();
const { body } = require('express-validator');
const taskController = require('../controllers/task.controller');
const { authenticate, adminOnly } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(authenticate);

// GET /api/tasks
router.get('/', taskController.getAll);

// GET /api/tasks/:id
router.get('/:id', taskController.getOne);

// POST /api/tasks  — admin only
router.post(
  '/',
  adminOnly,
  [
    body('title').notEmpty().withMessage('Title is required'),
    body('assigned_to').isUUID().withMessage('Valid employee ID required'),
    body('priority').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid priority'),
    body('due_date').optional().isDate().withMessage('Valid due_date required'),
  ],
  validate,
  taskController.create
);

// PUT /api/tasks/:id  — admin: full edit | employee: status only
router.put(
  '/:id',
  [
    body('status').optional().isIn(['pending', 'in_progress', 'completed', 'cancelled']).withMessage('Invalid status'),
    body('priority').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid priority'),
  ],
  validate,
  taskController.update
);

// DELETE /api/tasks/:id  — admin only
router.delete('/:id', adminOnly, taskController.delete);

module.exports = router;
