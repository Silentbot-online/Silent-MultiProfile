import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import test from 'node:test';
import {
  newSecret,totpCode,verifyTotp,wrapSecret,unwrapSecret,newRecoveryCodes,recoveryDigest
} from '../src/services/totp.mjs';

// RFC 6238 Appendix B. This public test key is ASCII "12345678901234567890".
const fixture='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
test('authenticator matches all six RFC 6238 SHA1 vectors, including post-2038 counters',()=>{
  for(const [seconds,eight] of [
    [59,'94287082'],[1111111109,'07081804'],[1111111111,'14050471'],
    [1234567890,'89005924'],[2000000000,'69279037'],[20000000000,'65353130']
  ]){
    const step=Math.floor(seconds/30);
    assert.equal(totpCode(fixture,step,8),eight);
    assert.equal(totpCode(fixture,step),eight.slice(-6));
    assert.equal(verifyTotp(fixture,eight.slice(-6),-1,seconds*1000),step);
  }
});

test('authenticator allows one step of skew, rejects stale codes and consumed counters',()=>{
  // RFC 4226 Appendix D, counters 0 through 3.
  assert.equal(verifyTotp(fixture,'755224',-1,0),0);
  assert.equal(verifyTotp(fixture,'755224',-1,30000),0);
  assert.equal(verifyTotp(fixture,'287082',-1,30000),1);
  assert.equal(verifyTotp(fixture,'359152',-1,30000),2);
  assert.equal(verifyTotp(fixture,'969429',-1,30000),null);
  assert.equal(verifyTotp(fixture,'755224',-1,60000),null);
  assert.equal(verifyTotp(fixture,'287082',1,59999),null);
  assert.equal(verifyTotp(fixture,'287082',2,60000),null);
  assert.equal(verifyTotp(fixture,'359152',1,60000),2);
  assert.equal(verifyTotp(fixture.toLowerCase().match(/.{4}/g).join(' '),' 287-082 ',0,59999),1);
});

test('malformed authenticator codes, secret keys and counters fail closed',()=>{
  for(const code of [287082,{},[],null,'','0287082','2870','287O82','94287082','287082\x00','-'.repeat(135)+'287082']){
    assert.equal(verifyTotp(fixture,code,-1,59000),null);
  }
  for(const secret of [undefined,'',fixture+'=',fixture.slice(1),'0'.repeat(32),'ß'.repeat(16)]){
    assert.equal(verifyTotp(secret,'287082',-1,59000),null);
    assert.throws(()=>totpCode(secret,1));
  }
  for(const step of [-1,2.2,'1',NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>totpCode(fixture,step));
  assert.throws(()=>totpCode(fixture,1,5));
  for(const previous of [null,'0',-2,Infinity,NaN,0.5])assert.equal(verifyTotp(fixture,'287082',previous,59000),null);
  for(const now of [-1,null,NaN,Infinity])assert.equal(verifyTotp(fixture,'287082',-1,now),null);
});

test('MFA key envelope authenticates ciphertext and account identity and uses fresh randomness',async()=>{
  const secret=newSecret(),password=randomUUID(),uuid=randomUUID();
  assert.match(secret,/^[A-Z2-7]{32}$/);
  assert.notEqual(secret,newSecret());
  const wrapped=await wrapSecret(secret,password,uuid);
  assert.ok(wrapped.length<=512&&!wrapped.includes(secret));
  assert.notEqual(wrapped,await wrapSecret(secret,password,uuid));
  assert.equal(await unwrapSecret(wrapped,password,uuid),secret);
  await assert.rejects(unwrapSecret(wrapped,password,randomUUID()));
  await assert.rejects(unwrapSecret(wrapped,randomUUID(),uuid));
  for(const index of [28,63]){
    const bytes=Buffer.from(wrapped.slice(3),'base64url');
    bytes[index]^=1;
    await assert.rejects(unwrapSecret('v1.'+bytes.toString('base64url'),password,uuid));
  }
  for(const malformed of [null,wrapped.slice(0,-1),wrapped+'=',wrapped.replace('v1.','v2.')]){
    await assert.rejects(unwrapSecret(malformed,password,uuid));
  }
  await assert.rejects(wrapSecret(secret,'',uuid));
  await assert.rejects(wrapSecret(secret,password,''));
});

test('recovery codes are distinct and grouped with consistent SHA-256 digests',()=>{
  const codes=newRecoveryCodes();
  assert.equal(codes.length,8);
  assert.equal(new Set(codes).size,8);
  for(const code of codes){
    assert.match(code,/^[A-F0-9]{4}(?:-[A-F0-9]{4}){7}$/);
    const raw=code.replaceAll('-','');
    const digest=createHash('sha256').update(raw).digest('hex');
    assert.equal(recoveryDigest(code),digest);
    assert.equal(recoveryDigest(raw.toLowerCase()),digest);
    assert.equal(recoveryDigest(' '+code.replaceAll('-',' ')+' '),digest);
  }
  for(const code of [null,'',{},'Z'.repeat(32),'123456','-'.repeat(150)+codes[0]])assert.equal(recoveryDigest(code),'');
});
