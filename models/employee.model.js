const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
const createTable = async () => {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

    CREATE TABLE IF NOT EXISTS employees (
      id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      employee_code VARCHAR(20)  UNIQUE NOT NULL,
      full_name     VARCHAR(100) NOT NULL,
      email         VARCHAR(150) UNIQUE NOT NULL,
      username      VARCHAR(50)  UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role          VARCHAR(20)  NOT NULL DEFAULT 'employee'
                        CHECK (role IN ('admin', 'employee')),
      department    VARCHAR(100),
      designation   VARCHAR(100),
      phone         VARCHAR(20),
      joining_date  DATE,
      is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_employees_role      ON employees(role);
    CREATE INDEX IF NOT EXISTS idx_employees_is_active ON employees(is_active);
  `);
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const SAFE_COLS = `
  id, employee_code, full_name, email, username, role,
  department, designation, phone, joining_date, is_active,
  created_at, updated_at
`;

// ─── Queries ──────────────────────────────────────────────────────────────────
const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT ${SAFE_COLS} FROM employees WHERE id = $1`, [id]
  );
  return rows[0] || null;
};

// Accepts username OR email — used at login
const findByLogin = async (identifier) => {
  const { rows } = await pool.query(
    `SELECT * FROM employees
     WHERE (username = $1 OR email = $1) AND is_active = TRUE`,
    [identifier.toLowerCase()]
  );
  return rows[0] || null;
};

const findAll = async ({ search, department, role, is_active, limit, offset }) => {
  const conditions = [];
  const params = [];
  let i = 1;

  if (search) {
    conditions.push(
      `(full_name ILIKE $${i} OR email ILIKE $${i} OR employee_code ILIKE $${i})`
    );
    params.push(`%${search}%`);
    i++;
  }
  if (department !== undefined) { conditions.push(`department = $${i}`); params.push(department); i++; }
  if (role       !== undefined) { conditions.push(`role = $${i}`);       params.push(role);       i++; }
  if (is_active  !== undefined) { conditions.push(`is_active = $${i}`);  params.push(is_active);  i++; }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*) FROM employees ${where}`, params
  );
  const { rows } = await pool.query(
    `SELECT ${SAFE_COLS} FROM employees ${where}
     ORDER BY full_name ASC LIMIT $${i} OFFSET $${i + 1}`,
    [...params, limit, offset]
  );
  return { total: parseInt(countRows[0].count), employees: rows };
};

const create = async ({
  employee_code, full_name, email, username, password_hash,
  role, department, designation, phone, joining_date,
}) => {
  const { rows } = await pool.query(
    `INSERT INTO employees
       (employee_code, full_name, email, username, password_hash,
        role, department, designation, phone, joining_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING ${SAFE_COLS}`,
    [
      employee_code, full_name, email.toLowerCase(), username.toLowerCase(),
      password_hash, role || 'employee',
      department || null, designation || null, phone || null, joining_date || null,
    ]
  );
  return rows[0];
};

const update = async (id, data) => {
  const allowed = ['full_name', 'department', 'designation', 'phone', 'joining_date', 'is_active', 'role'];
  const sets = [];
  const params = [];
  let i = 1;

  for (const key of allowed) {
    if (data[key] !== undefined) { sets.push(`${key} = $${i}`); params.push(data[key]); i++; }
  }
  if (!sets.length) return null;

  params.push(id);
  const { rows } = await pool.query(
    `UPDATE employees SET ${sets.join(', ')}, updated_at = NOW()
     WHERE id = $${i} RETURNING ${SAFE_COLS}`,
    params
  );
  return rows[0] || null;
};

const updatePassword = async (id, password_hash) => {
  await pool.query(
    `UPDATE employees SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
    [password_hash, id]
  );
};

// Soft delete — just deactivates the account
const softDelete = async (id) => {
  const { rows } = await pool.query(
    `UPDATE employees SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] || null;
};

const getNextCode = async () => {
  const { rows } = await pool.query(
    `SELECT employee_code FROM employees ORDER BY created_at DESC LIMIT 1`
  );
  if (!rows.length) return 'EMP001';
  const n = parseInt(rows[0].employee_code.replace(/\D/g, ''), 10) + 1;
  return `EMP${String(n).padStart(3, '0')}`;
};

module.exports = {
  createTable,
  findById, findByLogin, findAll,
  create, update, updatePassword, softDelete, getNextCode,
};
