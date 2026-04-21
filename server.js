require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');

const { connectDB }     = require('./config/db');
const { runMigrations } = require('./migrations/index');
const { seedAdmin }     = require('./migrations/seed');

const authRoutes       = require('./routes/auth.routes');
const employeeRoutes   = require('./routes/employee.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const dsrRoutes        = require('./routes/dsr.routes');
const leaveRoutes      = require('./routes/leave.routes');
const taskRoutes       = require('./routes/task.routes');
const holidayRoutes    = require('./routes/holiday.routes');

const app = express();

// ─── Security & parsing ───────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: (origin, cb) => {
    const allowed = (process.env.CLIENT_URL || 'http://localhost:3000')
      .split(',').map(o => o.trim());
    if (!origin || allowed.includes(origin)) return cb(null, true);
    cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10kb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// ─── Rate limiting ────────────────────────────────────────────────────────────
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, max: 200,
  message: { success: false, message: 'Too many requests, slow down.' },
}));
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' },
}));

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() })
);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',       authRoutes);
app.use('/api/employees',  employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/dsr',        dsrRoutes);
app.use('/api/leaves',     leaveRoutes);
app.use('/api/tasks',      taskRoutes);
app.use('/api/holidays',   holidayRoutes);

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((req, res) =>
  res.status(404).json({ success: false, message: `Not found: ${req.method} ${req.url}` })
);

// ─── Global error handler ─────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err.message);
  if (err.code === '23505') return res.status(409).json({ success: false, message: 'Duplicate entry.' });
  if (err.code === '23503') return res.status(400).json({ success: false, message: 'Referenced record not found.' });
  if (err.code === '22P02') return res.status(400).json({ success: false, message: 'Invalid ID format.' });
  res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

// ─── Boot sequence ────────────────────────────────────────────────────────────
const start = async () => {
  await connectDB();       // 1. connect to Supabase PostgreSQL
  await runMigrations();   // 2. CREATE TABLE IF NOT EXISTS for every model
  await seedAdmin();       // 3. insert default admin if none exists

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 EMS API on port ${PORT}  [${process.env.NODE_ENV || 'development'}]`);
    console.log(`   GET http://localhost:${PORT}/health\n`);
  });
};

start().catch(err => {
  console.error('❌ Startup failed:', err.message);
  process.exit(1);
});
