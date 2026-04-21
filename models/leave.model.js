const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
const createTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leaves (
      id             UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      employee_id    UUID         NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      employee_name  VARCHAR(100) NOT NULL,
      leave_type     VARCHAR(30)  NOT NULL
                         CHECK (leave_type IN ('casual', 'sick', 'earned', 'unpaid', 'other')),
      from_date      DATE         NOT NULL,
      to_date        DATE         NOT NULL,
      total_days     NUMERIC(3,1) NOT NULL,
      reason         TEXT         NOT NULL,
      status         VARCHAR(20)  NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
      reviewed_by    UUID         REFERENCES employees(id) ON DELETE SET NULL,
      review_comment TEXT,
      reviewed_at    TIMESTAMPTZ,
      created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      CHECK (to_date >= from_date)
    );

    CREATE INDEX IF NOT EXISTS idx_leaves_employee ON leaves(employee_id);
    CREATE INDEX IF NOT EXISTS idx_leaves_status   ON leaves(status);
    CREATE INDEX IF NOT EXISTS idx_leaves_dates    ON leaves(from_date, to_date);
  `);
};

// ─── Queries ──────────────────────────────────────────────────────────────────
const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT * FROM leaves WHERE id = $1`, [id]
  );
  return rows[0] || null;
};

const findAll = async ({ employee_id, status, from_date, to_date, limit, offset }) => {
  const conditions = [];
  const params = [];
  let i = 1;

  if (employee_id) { conditions.push(`employee_id = $${i}`);  params.push(employee_id); i++; }
  if (status)      { conditions.push(`status = $${i}`);       params.push(status);      i++; }
  if (from_date)   { conditions.push(`from_date >= $${i}`);   params.push(from_date);   i++; }
  if (to_date)     { conditions.push(`to_date <= $${i}`);     params.push(to_date);     i++; }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*) FROM leaves ${where}`, params
  );
  const { rows } = await pool.query(
    `SELECT * FROM leaves ${where}
     ORDER BY created_at DESC LIMIT $${i} OFFSET $${i + 1}`,
    [...params, limit, offset]
  );
  return { total: parseInt(countRows[0].count), records: rows };
};

// Total approved leave days used in a given year — for leave balance
const getApprovedDays = async (employee_id, year) => {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(total_days), 0) AS used
     FROM leaves
     WHERE employee_id = $1
       AND status = 'approved'
       AND EXTRACT(YEAR FROM from_date) = $2`,
    [employee_id, year]
  );
  return parseFloat(rows[0].used);
};

// ─── Mutations ────────────────────────────────────────────────────────────────
const create = async ({
  employee_id, employee_name, leave_type, from_date, to_date, total_days, reason,
}) => {
  const { rows } = await pool.query(
    `INSERT INTO leaves
       (employee_id, employee_name, leave_type, from_date, to_date, total_days, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING *`,
    [employee_id, employee_name, leave_type, from_date, to_date, total_days, reason]
  );
  return rows[0];
};

// Admin approves or rejects a pending leave
const review = async ({ id, status, reviewed_by, review_comment }) => {
  const { rows } = await pool.query(
    `UPDATE leaves
     SET status = $1, reviewed_by = $2, review_comment = $3,
         reviewed_at = NOW(), updated_at = NOW()
     WHERE id = $4 AND status = 'pending'
     RETURNING *`,
    [status, reviewed_by, review_comment || null, id]
  );
  return rows[0] || null;
};

// Employee cancels their own pending leave
const cancel = async (id, employee_id) => {
  const { rows } = await pool.query(
    `UPDATE leaves SET status = 'cancelled', updated_at = NOW()
     WHERE id = $1 AND employee_id = $2 AND status = 'pending'
     RETURNING *`,
    [id, employee_id]
  );
  return rows[0] || null;
};

module.exports = {
  createTable,
  findById, findAll, getApprovedDays,
  create, review, cancel,
};
