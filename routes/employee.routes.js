const router = require('express').Router();
const { body } = require('express-validator');
const employeeController = require('../controllers/employee.controller');
const { authenticate, adminOnly } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

// All routes require login
router.use(authenticate);

// GET /api/employees
router.get('/', employeeController.getAll);

// GET /api/employees/:id
router.get('/:id', employeeController.getOne);

// POST /api/employees  — admin only
router.post(
  '/',
  adminOnly,
  [
    body('full_name').notEmpty().withMessage('Full name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('username').isLength({ min: 3 }).withMessage('Username min 3 chars'),
    body('password').isLength({ min: 6 }).withMessage('Password min 6 chars'),
  ],
  validate,
  employeeController.create
);

// PUT /api/employees/:id
router.put('/:id', employeeController.update);

// DELETE /api/employees/:id  — admin only (soft delete)
router.delete('/:id', adminOnly, employeeController.delete);

// PUT /api/employees/:id/reset-password  — admin only
router.put(
  '/:id/reset-password',
  adminOnly,
  [body('new_password').isLength({ min: 6 }).withMessage('Password min 6 chars')],
  validate,
  employeeController.resetPassword
);

module.exports = router;
