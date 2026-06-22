/**
 * Database Connection Pool (MySQL)
 * Creates a persistent connection pool using mysql2/promise.
 */

const mysql = require('mysql2/promise');
const config = require('../config/app');
const logger = require('../utils/logger');

let pool = null;

/**
 * Initialize the MySQL connection pool.
 * Call this once at startup.
 */
async function initDatabase() {
  if (pool) return pool;

  pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    timezone: '+07:00', // WIB
    dateStrings: true,
  });

  // Test connection
  try {
    const conn = await pool.getConnection();
    logger.info(`✅ Database connected: ${config.db.host}:${config.db.port}/${config.db.name}`);
    conn.release();
  } catch (err) {
    logger.error('❌ Database connection failed', { error: err.message });
    throw err;
  }

  return pool;
}

/**
 * Get the pool instance (must call initDatabase first).
 */
function getPool() {
  if (!pool) throw new Error('Database not initialized. Call initDatabase() first.');
  return pool;
}

/**
 * Execute a query with automatic connection management.
 * @param {string} sql - SQL query string
 * @param {Array} params - Query parameters
 * @returns {Promise<Array>} Query results
 */
async function query(sql, params = []) {
  const db = getPool();
  const [rows] = await db.execute(sql, params);
  return rows;
}

/**
 * Execute a query and return the first row only.
 */
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

module.exports = { initDatabase, getPool, query, queryOne };
