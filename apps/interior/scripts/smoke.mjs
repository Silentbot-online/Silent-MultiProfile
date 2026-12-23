/** Read-only deployment smoke test; no real accounts, mail or DB writes. */
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
const degraded = process.env.SMOKE_EXPECT_DEGRADED === '1';
const origin = new URL(base);
if (!['http:', 'https:'].includes(origin.protocol)) throw Error('SMOKE_BASE_URL must use HTTP(S)');
if (origin.username || origin.password) throw Error('Credentials are not allowed in SMOKE_BASE_URL');

let failed = false;
async function check(path, expectedStatus, contentType, verify) {
  try {
    const res = await fetch(new URL(path, origin), {signal: AbortSignal.timeout(7000), redirect:'manual'});
    const type = res.headers.get('content-type') || '';
    const body = await res.text();
    const ok = res.status === expectedStatus && type.includes(contentType) && (!verify || verify(body));
    console.log(`${ok ? 'PASS' : 'FAIL'} ${path} expected=${expectedStatus} actual=${res.status} type=${type.split(';')[0]}`);
    if (!ok) failed = true;
  } catch (err) {
    failed = true;
    console.log(`FAIL ${path} error=${err.name}`);
  }
}
await check('/', 200, 'text/html', body => body.includes('Silent MultiProfile'));
await check('/app.js', 200, 'javascript', body => body.includes('Silent MultiProfile'));
await check('/api/live', 200, 'application/json', body => JSON.parse(body).ok === true);
await check('/api/not-an-endpoint', 404, 'application/json', body => Boolean(JSON.parse(body).error));
await check('/api/me', 401, 'application/json', body => Boolean(JSON.parse(body).error));
await check('/api/health', degraded ? 503 : 200, 'application/json', body => JSON.parse(body).ok === !degraded);
if (failed) process.exitCode = 1;
