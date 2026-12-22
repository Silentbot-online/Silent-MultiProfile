import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mailConfigured} from '../src/services/email.mjs';
import {spec} from '../src/database/schema.mjs';
test('SMTP requires one matching sender and encrypted transport',()=>{
  const env={SMTP_HOST:'smtp.example.com',SMTP_PORT:'465',SMTP_SECURE:'true',SMTP_USER:'noreply@example.com',SMTP_FROM:'noreply@example.com',SMTP_PASS:'test-only',APP_URL:'https://example.com'};
  assert.ok(mailConfigured(env));
  for(const bad of [{SMTP_FROM:'invalid'},{SMTP_FROM:'other@example.com'},{SMTP_SECURE:'false'},{SMTP_PORT:'25'},{SMTP_USER:''},{SMTP_PASS:''}])
    assert.equal(mailConfigured({...env,...bad}),false);
  assert.ok(mailConfigured({...env,SMTP_PORT:'587',SMTP_SECURE:'false'}));
});
test('schema preflight uses the existing tables without modifying them',async()=>{
  const source=await readFile(new URL('../database/migrations/001-check-existing.sql',import.meta.url),'utf8');
  assert.equal(Object.keys(spec).length,8);
  for(const [table,columns] of Object.entries(spec))assert.ok(source.includes('SELECT '+columns+' FROM '+table+' LIMIT 0;'));
  assert.doesNotMatch(source,/\b(DROP|UPDATE|INSERT|DELETE|ALTER|CREATE)\b/i);
});
test('login and account flows are linked and support pasteable codes',async()=>{
  const js=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
  for(const text of ['Welcome back','Every workspace.','/register','/resend','/forgot-password','/reset-password','/verify-email','one-time-code','/dashboard'])assert.ok(js.includes(text));
  assert.doesNotMatch(js,/style="/);
  assert.match(js,/history\.replaceState/);
});
