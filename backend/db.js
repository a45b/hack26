import pg from 'pg';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbType = process.env.DB_TYPE || 'sqlite';

let pgPool = null;
let sqliteDb = null;

if (dbType === 'postgres') {
  pgPool = new Pool({
    user: process.env.POSTGRES_USER || 'crm_user',
    host: process.env.POSTGRES_HOST || 'localhost',
    database: process.env.POSTGRES_DB || 'crm_db',
    password: process.env.POSTGRES_PASSWORD || 'crm_password',
    port: process.env.POSTGRES_PORT || 5432,
  });
} else {
  const dbPath = path.join(__dirname, 'crm.db');
  sqliteDb = new Database(dbPath);
}

export async function initDb() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  if (dbType === 'postgres') {
    await pgPool.query(schema);
  } else {
    sqliteDb.exec(schema);
  }
}

// Queries should be written using Postgres syntax: $1, $2, etc.
export async function query(text, params = []) {
  if (dbType === 'postgres') {
    const res = await pgPool.query(text, params);
    return res.rows;
  } else {
    // Replace $1, $2 with ? for SQLite
    const sqliteText = text.replace(/\\$\\d+/g, '?');
    const stmt = sqliteDb.prepare(sqliteText);
    
    if (text.trim().toUpperCase().startsWith('SELECT')) {
      return stmt.all(...params);
    } else {
      const info = stmt.run(...params);
      return { lastInsertRowid: info.lastInsertRowid, changes: info.changes };
    }
  }
}

export async function queryOne(text, params = []) {
  const rows = await query(text, params);
  return rows.length > 0 ? rows[0] : null;
}
