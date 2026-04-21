const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
const createTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS holidays (
      id          UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      name        VARCHAR(150) NOT NULL,
      date        DATE         UNIQUE NOT NULL,
      description TEXT,
      created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays(date);
  `);
};

// ─── Queries ──────────────────────────────────────────────────────────────────
const findAll = async (year) => {
  const query = year
    ? `SELECT * FROM holidays WHERE EXTRACT(YEAR FROM date) = $1 ORDER BY date ASC`
    : `SELECT * FROM holidays ORDER BY date ASC`;

  const { rows } = await pool.query(query, year ? [year] : []);
  return rows;
};

const findByDate = async (date) => {
  const { rows } = await pool.query(
    `SELECT * FROM holidays WHERE date = $1`, [date]
  );
  return rows[0] || null;
};

// ─── Mutations ────────────────────────────────────────────────────────────────
const create = async ({ name, date, description }) => {
  const { rows } = await pool.query(
    `INSERT INTO holidays (name, date, description)
     VALUES ($1,$2,$3) RETURNING *`,
    [name, date, description || null]
  );
  return rows[0];
};

const update = async (id, { name, date, description }) => {
  const { rows } = await pool.query(
    `UPDATE holidays
     SET name = $1, date = $2, description = $3, updated_at = NOW()
     WHERE id = $4 RETURNING *`,
    [name, date, description || null, id]
  );
  return rows[0] || null;
};

const remove = async (id) => {
  const { rows } = await pool.query(
    `DELETE FROM holidays WHERE id = $1 RETURNING id`, [id]
  );
  return rows[0] || null;
};

module.exports = {
  createTable,
  findAll, findByDate,
  create, update, remove,
};
