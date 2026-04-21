const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // required for Supabase
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

const connectDB = async () => {
  const client = await pool.connect();
  const res = await client.query('SELECT NOW()');
  client.release();
  console.log(`✅ Database connected: ${res.rows[0].now}`);
};

module.exports = { pool, connectDB };
