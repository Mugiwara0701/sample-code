const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

/**
 * Creates a default admin account only if no admin exists yet.
 * Safe to call on every server start.
 */
const seedAdmin = async () => {
  const { rows } = await pool.query(
    `SELECT id FROM employees WHERE role = 'admin' LIMIT 1`
  );

  if (rows.length) {
    console.log('⏭️  Seed skipped — admin already exists.\n');
    return;
  }

  const password_hash = await bcrypt.hash('Admin@123', 10);

  await pool.query(
    `INSERT INTO employees
       (employee_code, full_name, email, username, password_hash, role, department, designation)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'EMP001', 'System Admin', 'admin@company.com',
      'admin', password_hash, 'admin', 'Management', 'System Administrator',
    ]
  );

  console.log('✅ Default admin seeded:');
  console.log('   Username : admin');
  console.log('   Password : Admin@123');
  console.log('   ⚠️  Change this password immediately after first login!\n');
};

module.exports = { seedAdmin };
