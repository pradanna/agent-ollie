/**
 * Database Migration Runner
 * Run this once to set up the database schema.
 * Usage: node src/database/migrate.js
 */

const fs   = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function runMigrations() {
  // Connect WITHOUT specifying database (since we may be creating it)
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST || 'localhost',
    port:     parseInt(process.env.DB_PORT || '3306', 10),
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    multipleStatements: true,
  });

  console.log('🚀 Running migrations...\n');

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const filePath = path.join(MIGRATIONS_DIR, file);
    const sql = fs.readFileSync(filePath, 'utf8');
    console.log(`  ▶ Applying: ${file}`);
    try {
      await conn.query(sql);
      console.log(`  ✅ Done: ${file}`);
    } catch (err) {
      console.error(`  ❌ Failed: ${file}\n     ${err.message}`);
      await conn.end();
      process.exit(1);
    }
  }

  await conn.end();
  console.log('\n🎉 All migrations applied successfully!');
}

runMigrations().catch(err => {
  console.error('Migration error:', err.message);
  process.exit(1);
});
