import 'node:process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool } from '../server/db.mjs';
const pathToSql = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../database/schema.sql');
const sql = await readFile(pathToSql, 'utf8');
// Split this controlled schema at statement terminators; never use untrusted SQL.
const statements = sql.replace(/^--.*$/gm, '').split(';').map(s=>s.trim()).filter(Boolean);
const pool = await getPool();
try {
  for (const statement of statements) await pool.query(statement);
  console.log(`Schema applied: ${statements.length} idempotent CREATE TABLE statements`);
} finally { await pool.end(); }
