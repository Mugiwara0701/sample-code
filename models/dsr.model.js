const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
// entries is JSONB — stores the sheet rows directly in the column.
// Shape: [{ project, task, hours, status, remarks }]
// This avoids a separate dsr_entries table while keeping it queryable.

const createTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dsr (
      id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      employee_id   UUID         NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      employee_name VARCHAR(100) NOT NULL,
      date          DATE         NOT NULL,
      week_number   INTEGER      NOT NULL,
      year          INTEGER      NOT NULL,
      entries       JSONB        NOT NULL DEFAULT '[]',
      total_hours   NUMERIC(4,2) NOT NULL DEFAULT 0,
      is_locked     BOOLEAN      NOT NULL DEFAULT FALSE,
      submit_lat    NUMERIC(10,7),
      submit_lng    NUMERIC(10,7),
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      UNIQUE (employee_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_dsr_emp_date  ON dsr(employee_id, date);
    CREATE INDEX IF NOT EXISTS idx_dsr_week_year ON dsr(week_number, year);
    CREATE INDEX IF NOT EXISTS idx_dsr_locked    ON dsr(is_locked);
  `);
};

// ─── Queries ──────────────────────────────────────────────────────────────────
const findByEmployeeAndDate = async (employee_id, date) => {
  const { rows } = await pool.query(
    `SELECT * FROM dsr WHERE employee_id = $1 AND date = $2`,
    [employee_id, date]
  );
  return rows[0] || null;
};

const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT d.*, e.department FROM dsr d
     JOIN employees e ON e.id = d.employee_id
     WHERE d.id = $1`,
    [id]
  );
  return rows[0] || null;
};

const findAll = async ({ employee_id, from_date, to_date, week_number, year, limit, offset }) => {
  const conditions = [];
  const params = [];
  let i = 1;

  if (employee_id) { conditions.push(`employee_id = $${i}`);  params.push(employee_id);  i++; }
  if (from_date)   { conditions.push(`date >= $${i}`);        params.push(from_date);    i++; }
  if (to_date)     { conditions.push(`date <= $${i}`);        params.push(to_date);      i++; }
  if (week_number) { conditions.push(`week_number = $${i}`);  params.push(week_number);  i++; }
  if (year)        { conditions.push(`year = $${i}`);         params.push(year);         i++; }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*) FROM dsr ${where}`, params
  );
  const { rows } = await pool.query(
    `SELECT id, employee_id, employee_name, date, week_number, year,
            total_hours, is_locked, created_at, updated_at
     FROM dsr ${where}
     ORDER BY date DESC LIMIT $${i} OFFSET $${i + 1}`,
    [...params, limit, offset]
  );
  return { total: parseInt(countRows[0].count), records: rows };
};

// ─── Mutations ────────────────────────────────────────────────────────────────
const create = async ({
  employee_id, employee_name, date, week_number, year,
  entries, total_hours, lat, lng,
}) => {
  const { rows } = await pool.query(
    `INSERT INTO dsr
       (employee_id, employee_name, date, week_number, year,
        entries, total_hours, submit_lat, submit_lng)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      employee_id, employee_name, date, week_number, year,
      JSON.stringify(entries), total_hours, lat, lng,
    ]
  );
  return rows[0];
};

const update = async (id, { entries, total_hours }) => {
  const { rows } = await pool.query(
    `UPDATE dsr
     SET entries = $1, total_hours = $2, updated_at = NOW()
     WHERE id = $3 AND is_locked = FALSE
     RETURNING *`,
    [JSON.stringify(entries), total_hours, id]
  );
  return rows[0] || null; // null means it was locked
};

// Lock all DSRs from weeks before the given week — called on every DSR submit
const lockPreviousWeeks = async (current_week, current_year) => {
  const { rowCount } = await pool.query(
    `UPDATE dsr SET is_locked = TRUE
     WHERE is_locked = FALSE
       AND (year < $2 OR (year = $2 AND week_number < $1))`,
    [current_week, current_year]
  );
  return rowCount;
};

module.exports = {
  createTable,
  findByEmployeeAndDate, findById, findAll,
  create, update, lockPreviousWeeks,
};
