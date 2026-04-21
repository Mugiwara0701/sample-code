const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
const createTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS attendance (
      id             UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      employee_id    UUID         NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      employee_name  VARCHAR(100) NOT NULL,
      date           DATE         NOT NULL,
      check_in_time  TIMESTAMPTZ,
      check_out_time TIMESTAMPTZ,
      working_hours  NUMERIC(4,2),
      status         VARCHAR(20)  NOT NULL DEFAULT 'present'
                         CHECK (status IN ('present', 'absent', 'half_day', 'on_leave')),
      check_in_lat   NUMERIC(10,7),
      check_in_lng   NUMERIC(10,7),
      check_out_lat  NUMERIC(10,7),
      check_out_lng  NUMERIC(10,7),
      created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      UNIQUE (employee_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance(employee_id, date);
    CREATE INDEX IF NOT EXISTS idx_attendance_date     ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_status   ON attendance(status);
  `);
};

// ─── Queries ──────────────────────────────────────────────────────────────────
const findByEmployeeAndDate = async (employee_id, date) => {
  const { rows } = await pool.query(
    `SELECT * FROM attendance WHERE employee_id = $1 AND date = $2`,
    [employee_id, date]
  );
  return rows[0] || null;
};

const findAll = async ({ employee_id, from_date, to_date, status, limit, offset }) => {
  const conditions = [];
  const params = [];
  let i = 1;

  if (employee_id) { conditions.push(`employee_id = $${i}`); params.push(employee_id); i++; }
  if (from_date)   { conditions.push(`date >= $${i}`);        params.push(from_date);   i++; }
  if (to_date)     { conditions.push(`date <= $${i}`);        params.push(to_date);     i++; }
  if (status)      { conditions.push(`status = $${i}`);       params.push(status);      i++; }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*) FROM attendance ${where}`, params
  );
  const { rows } = await pool.query(
    `SELECT * FROM attendance ${where}
     ORDER BY date DESC, check_in_time DESC
     LIMIT $${i} OFFSET $${i + 1}`,
    [...params, limit, offset]
  );
  return { total: parseInt(countRows[0].count), records: rows };
};

// Summary counts for a date range — used in the employee report card
const getSummary = async (employee_id, from_date, to_date) => {
  const { rows } = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'present')  AS present,
       COUNT(*) FILTER (WHERE status = 'absent')   AS absent,
       COUNT(*) FILTER (WHERE status = 'half_day') AS half_day,
       COUNT(*) FILTER (WHERE status = 'on_leave') AS on_leave,
       COALESCE(SUM(working_hours), 0)             AS total_hours,
       COALESCE(
         AVG(working_hours) FILTER (WHERE working_hours IS NOT NULL), 0
       )                                           AS avg_hours
     FROM attendance
     WHERE employee_id = $1 AND date BETWEEN $2 AND $3`,
    [employee_id, from_date, to_date]
  );
  return rows[0];
};

// Admin daily report — all employees for a given date
const getDailyReport = async (date) => {
  const { rows } = await pool.query(
    `SELECT a.*, e.department, e.designation
     FROM attendance a
     JOIN employees e ON e.id = a.employee_id
     WHERE a.date = $1
     ORDER BY a.employee_name`,
    [date]
  );
  return rows;
};

// ─── Mutations ────────────────────────────────────────────────────────────────
const checkIn = async ({ employee_id, employee_name, date, check_in_time, lat, lng }) => {
  const { rows } = await pool.query(
    `INSERT INTO attendance
       (employee_id, employee_name, date, check_in_time, status, check_in_lat, check_in_lng)
     VALUES ($1,$2,$3,$4,'present',$5,$6)
     RETURNING *`,
    [employee_id, employee_name, date, check_in_time, lat, lng]
  );
  return rows[0];
};

const checkOut = async ({ id, check_out_time, working_hours, lat, lng }) => {
  const { rows } = await pool.query(
    `UPDATE attendance
     SET check_out_time = $1, working_hours = $2,
         check_out_lat = $3, check_out_lng = $4, updated_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [check_out_time, working_hours, lat, lng, id]
  );
  return rows[0] || null;
};

// Admin can manually correct a status
const updateStatus = async (id, status) => {
  const { rows } = await pool.query(
    `UPDATE attendance SET status = $1, updated_at = NOW()
     WHERE id = $2 RETURNING *`,
    [status, id]
  );
  return rows[0] || null;
};

module.exports = {
  createTable,
  findByEmployeeAndDate, findAll, getSummary, getDailyReport,
  checkIn, checkOut, updateStatus,
};
