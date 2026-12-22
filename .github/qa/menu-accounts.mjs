// Isolated role tests. CI copies this runner to portal/release-tools for relative imports.
import {execFileSync, spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {mkdtempSync, readFileSync, rmdirSync, unlinkSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';

const accounts = process.env.SMP_BROWSER_MYSQL === '1';
const base = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const server = createServer();
const testName = 'u' + randomBytes(6).readUIntBE(0, 6) + '_mpqa1222';
let admin, createdSchema, createdUser, pool, sink;
for (const key of Object.keys(process.env)) {
  if (/^(DB_|SMTP_|SMP_STAGE$|DATABASE_URL$)/.test(key)) delete process.env[key];
}

async function fixtures() {
  if (process.env.GITHUB_ACTIONS !== 'true' || (process.env.PORTAL_RUNNER_TYPE || process.env.RUNNER_ENVIRONMENT) !== 'github-hosted'
      || process.platform !== 'linux') throw Error('Account tests require a disposable GitHub-hosted Linux runner');
  const mysql = (await import('mysql2/promise')).default;
  // Runner image's preinstalled local MySQL. Use a new, schema-scoped login in the app.
  const socketPath = '/var/run/mysqld/mysqld.sock';
  const local = 'localhost';
  admin = await mysql.createConnection({socketPath, user: 'root', password: 'root'});
  const pw = randomBytes(32).toString('hex');
  await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [testName]);
  createdSchema = true;
  await admin.query('CREATE USER ?@? IDENTIFIED BY ?', [testName, local, pw]);
  createdUser = true;
  await admin.query('GRANT ALL ON ??.* TO ?@?', [testName, testName, local]);
  Object.assign(process.env, {
    DB_USER: testName, DB_NAME: testName, DB_PASSWORD: pw, DB_HOST: host, DB_PORT: '3306',
    SMP_STAGE: 'mpqa1222'
  });
  pool = await (await import('../src/database/db.mjs')).getPool({socketPath});
  for (const file of ['schema.sql', 'seed.sql']) {
    const sql = readFileSync(join(base, 'database', file), 'utf8').replace(/^--.*$/gm, '');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await pool.query(statement);
  }
  const dir = mkdtempSync(join(tmpdir(), 'portal-ci-'));
  const key = join(dir, 'key.pem'), cert = join(dir, 'cert.pem');
  try {
    execFileSync('openssl', ['req', '-newkey', 'rsa:2048', '-x509', '-nodes',
      '-keyout', key, '-out', cert, '-subj', '/CN=localhost', '-days', '1',
      '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], {stdio: 'ignore'});
    const {captureMail} = await import('../tests/smtp-capture.mjs');
    sink = await captureMail({key: readFileSync(key), cert: readFileSync(cert)});
  } finally {
    for (const path of [key, cert]) {
      try { unlinkSync(path); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    rmdirSync(dir);
  }
}

try {
  process.env.NODE_ENV = 'development';
  if (!accounts) throw Error('Requires disposable MySQL');
  await fixtures();
  const {hashPassword} = await import('../src/middleware/security.mjs');
  process.env.SMP_MENU_PASSWORD = randomBytes(20).toString('hex');
  const hash = await hashPassword(process.env.SMP_MENU_PASSWORD);
  for (const role of ['user','admin']) {
    const [roles] = await pool.query('SELECT id FROM roles WHERE name=?', [role]);
    const roleID = roles[0].id;
    const [made] = await pool.query(
      "INSERT INTO users(uuid,email,full_name,password_hash,role_id,status) VALUES(UUID(),?,?,?,?,'active')",
      [role+'@stage.invalid', 'Menu Tester', hash, roleID]);
    await pool.query('INSERT INTO user_roles(user_id,role_id) VALUES(?,?)', [made.insertId, roleID]);
  }
  server.listen(0, host);
  await once(server, 'listening');
  process.env.APP_URL = 'http://' + host + ':' + server.address().port;
  server.on('request', (await import('../src/backend/app.mjs')).handleRequest);
  const env = {...process.env, PREVIEW_URL: process.env.APP_URL, INBOX_TEST: accounts ? '1' : '0'};
  for (const key of Object.keys(env)) if (/^(DB_|SMTP_|SMP_STAGE$)/.test(key)) delete env[key];
  const child = spawn('python3', ['-u', 'tests/menus.py'], {
    cwd: base, env, timeout: 180000, stdio: ['pipe', 'pipe', 'inherit']
  });
  // The browser test can read one captured message at a time on a private pipe.
  // No token, password or backup code should be sent to CI output or screenshots.
  createInterface({input: child.stdout}).on('line', line => {
    if (line === 'READ_CAPTURE' && sink) {
      child.stdin.write(Buffer.from(sink.messages.shift() || '').toString('base64') + '\n');
    } else console.log(line);
  });
  const [status] = await once(child, 'close');
  if (status !== 0) throw Error('Playwright checks failed');
} finally {
  server.close();
  server.closeAllConnections();
  sink?.server.close();
  await pool?.end();
  if (createdSchema) await admin.query('DROP DATABASE ??', [testName]);
  if (createdUser) await admin.query('DROP USER ?@?', [testName, 'localhost']);
  await admin?.end();
}
