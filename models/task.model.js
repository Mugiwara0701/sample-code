const { pool } = require('../config/db');

// ─── Schema ───────────────────────────────────────────────────────────────────
const createTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
      title         VARCHAR(200) NOT NULL,
      description   TEXT,
      assigned_to   UUID         NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      assigned_by   UUID         NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      assignee_name VARCHAR(100) NOT NULL,
      priority      VARCHAR(20)  NOT NULL DEFAULT 'medium'
                        CHECK (priority IN ('low', 'medium', 'high', 'critical')),
      status        VARCHAR(30)  NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
      due_date      DATE,
      completed_at  TIMESTAMPTZ,
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_tasks_status      ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_priority    ON tasks(priority);
  `);
};

// ─── Queries ──────────────────────────────────────────────────────────────────
const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT t.*, ab.full_name AS assigned_by_name
     FROM tasks t
     JOIN employees ab ON ab.id = t.assigned_by
     WHERE t.id = $1`,
    [id]
  );
  return rows[0] || null;
};

const findAll = async ({ assigned_to, assigned_by, status, priority, limit, offset }) => {
  const conditions = [];
  const params = [];
  let i = 1;

  if (assigned_to) { conditions.push(`t.assigned_to = $${i}`); params.push(assigned_to); i++; }
  if (assigned_by) { conditions.push(`t.assigned_by = $${i}`); params.push(assigned_by); i++; }
  if (status)      { conditions.push(`t.status = $${i}`);      params.push(status);      i++; }
  if (priority)    { conditions.push(`t.priority = $${i}`);    params.push(priority);    i++; }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*) FROM tasks t ${where}`, params
  );
  const { rows } = await pool.query(
    `SELECT t.*, ab.full_name AS assigned_by_name
     FROM tasks t
     JOIN employees ab ON ab.id = t.assigned_by
     ${where}
     ORDER BY
       CASE t.priority
         WHEN 'critical' THEN 1 WHEN 'high' THEN 2
         WHEN 'medium'   THEN 3 ELSE 4
       END,
       t.due_date ASC NULLS LAST,
       t.created_at DESC
     LIMIT $${i} OFFSET $${i + 1}`,
    [...params, limit, offset]
  );
  return { total: parseInt(countRows[0].count), records: rows };
};

// ─── Mutations ────────────────────────────────────────────────────────────────
const create = async ({
  title, description, assigned_to, assigned_by, assignee_name, priority, due_date,
}) => {
  const { rows } = await pool.query(
    `INSERT INTO tasks
       (title, description, assigned_to, assigned_by, assignee_name, priority, due_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING *`,
    [title, description || null, assigned_to, assigned_by, assignee_name, priority || 'medium', due_date || null]
  );
  return rows[0];
};

const update = async (id, data) => {
  const allowed = ['title', 'description', 'priority', 'due_date', 'status'];
  const sets = [];
  const params = [];
  let i = 1;

  for (const key of allowed) {
    if (data[key] !== undefined) { sets.push(`${key} = $${i}`); params.push(data[key]); i++; }
  }
  // Auto-set completed_at when status flips to completed
  if (data.status === 'completed') {
    sets.push(`completed_at = $${i}`);
    params.push(new Date());
    i++;
  }
  if (!sets.length) return null;

  params.push(id);
  const { rows } = await pool.query(
    `UPDATE tasks SET ${sets.join(', ')}, updated_at = NOW()
     WHERE id = $${i} RETURNING *`,
    params
  );
  return rows[0] || null;
};

const remove = async (id) => {
  const { rows } = await pool.query(
    `DELETE FROM tasks WHERE id = $1 RETURNING id`, [id]
  );
  return rows[0] || null;
};

module.exports = {
  createTable,
  findById, findAll,
  create, update, remove,
};
