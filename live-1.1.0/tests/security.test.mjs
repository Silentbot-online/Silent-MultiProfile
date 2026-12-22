import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,validateEmail,validateHomepage,cleanText,safeEq} from '../src/middleware/security.mjs';
test('password hashing rejects incorrect passwords',async()=>{
  const h=await hashPassword('an excellent long password');
  assert.equal(await verifyPassword('an excellent long password',h),true);
  assert.equal(await verifyPassword('wrong password',h),false);
});
test('strict domain and URL validation',()=>{
  assert.equal(validateEmail('person@example.com'),true);
  assert.equal(validateEmail('not-an-email'),false);
  assert.equal(validateEmail('test@example.com,another@example.com'),false);
  assert.equal(validateEmail('someone@example.com\nBcc:attacker@example.com'),false);
  assert.throws(()=>validateHomepage('javascript:alert(1)'));
  assert.throws(()=>validateHomepage('https://user:pass@example.com/'));
  assert.equal(validateHomepage('https://example.com'),'https://example.com/');
});
test('safe helpers',()=>{
  assert.equal(cleanText('  abc  ',5),'abc');
  assert.equal(safeEq('hi','hi'),true);
  assert.equal(safeEq('hi','bye'),false);
});
