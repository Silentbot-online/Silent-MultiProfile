import test from 'node:test';
import assert from 'node:assert/strict';
import {accountName, passwordChangeError} from '../src/services/account.mjs';

test('display names support Unicode, apostrophes and spaces without silent truncation', () => {
  assert.equal(accountName("  Anne O'Neill  "), "Anne O'Neill");
  assert.equal(accountName('  বাংলা নাম '), 'বাংলা নাম');
  assert.equal(accountName('Jose\u0301'), 'José');
  assert.equal(accountName('A'.repeat(120)), 'A'.repeat(120));
  for (const bad of [null, [], 1, {}, '   ', 'X', 'A'.repeat(121), 'a\nb', 'x\u202ey', 'x\ud800z', '...']) {
    assert.equal(accountName(bad), null);
  }
});

test('password changes require current credentials and a distinct valid new password', () => {
  const old = 'OlderExamplePassword';
  for (const bad of [null, 1, {}, false, '', 'x'.repeat(257)]) {
    assert.ok(passwordChangeError(bad, 'NewExamplePassword'));
  }
  for (const bad of [null, false, [], {}, old, 'short', '😀'.repeat(6), 'x'.repeat(73), 'é'.repeat(37), 'A'.repeat(14)+'\ud800']) {
    assert.ok(passwordChangeError(old, bad));
  }
  assert.equal(passwordChangeError(old, 'x'.repeat(12)), null);
  assert.equal(passwordChangeError(old, 'é'.repeat(36)), null);
  assert.equal(passwordChangeError('x'.repeat(256), 'y'.repeat(72)), null);
});
