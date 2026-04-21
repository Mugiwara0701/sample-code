const router = require('express').Router();
const { body } = require('express-validator');
const dsrController = require('../controllers/dsr.controller');
const { authenticate } = require('../middleware/auth');
const { requireOfficeLocation } = require('../middleware/geo');
const { validate } = require('../middleware/validate');

router.use(authenticate);

// GET /api/dsr
router.get('/', dsrController.getAll);

// GET /api/dsr/date/:date  — fetch DSR for a specific date (YYYY-MM-DD)
router.get('/date/:date', dsrController.getByDate);

// GET /api/dsr/:id
router.get('/:id', dsrController.getOne);

// POST /api/dsr  — geo-restricted
router.post(
  '/',
  [
    body('date').isDate().withMessage('Valid date required (YYYY-MM-DD)'),
    body('entries').isArray({ min: 1 }).withMessage('At least one entry is required'),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  ],
  validate,
  requireOfficeLocation,
  dsrController.create
);

// PUT /api/dsr/:id  — geo-restricted, only current week entries
router.put(
  '/:id',
  [
    body('entries').isArray({ min: 1 }).withMessage('At least one entry is required'),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  ],
  validate,
  requireOfficeLocation,
  dsrController.update
);

module.exports = router;
