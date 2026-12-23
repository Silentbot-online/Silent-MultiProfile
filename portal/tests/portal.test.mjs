import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {describeAgent,deviceLabel,newState,parseState,publicDevice} from '../src/services/devices.mjs';
import {profileData} from '../src/services/profiles.mjs';

test('mobile and desktop device summaries exclude private session state',()=>{
  assert.deepEqual(describeAgent('Mozilla/5.0 (iPhone; CPU) Mobile/1 Safari/604.1'),{system:'iOS',kind:'Phone',browser:'Safari'});
  assert.equal(describeAgent('Android 13 Chrome/120.0').kind,'Tablet');
  assert.equal(describeAgent('Android 14 Chrome/125.0 Mobile').kind,'Phone');
  assert.equal(describeAgent('Windows NT 10.0 Chrome/111 Edg/121').browser,'Edge');
  const digest='a'.repeat(64);
  assert.deepEqual(parseState(digest),{csrf:digest});
  const state=parseState(newState(digest,'Windows NT 10.0 Chrome/123'));
  state.profile=2;
  const row={payload:JSON.stringify(state),id:'one'};
  assert.equal(publicDevice(row,'one',new Set()).profileId,null);
  const summary=publicDevice(row,'one',new Set([2]));
  assert.equal(summary.profileId,2);
  assert.equal(summary.current,true);
  assert.equal(JSON.stringify(summary).includes(digest),false);
  assert.equal(deviceLabel(' tablet '),'tablet');
  assert.equal(deviceLabel('phone\nspoof'),null);
  assert.equal(deviceLabel('x'.repeat(49)),null);
});

test('profile matching validates the platform, device and URL',()=>{
  const profile={name:' Work ',device_type:'phone',os:'iOS',browser:'Safari',homepage:'https://example.org'};
  assert.equal(profileData(profile).homepage,'https://example.org/');
  assert.equal(profileData(profile).name,'Work');
  for(const fields of [{name:''},{os:'unsupported'},{device_type:'invalid'},{browser:'invalid'},{homepage:'javascript:alert(1)'},{homepage:'https://user@example.org/'}])assert.throws(()=>profileData({...profile,...fields}));
});

test('landing page has four summary cards, six features and working account targets',async()=>{
  const text=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.equal(text.split('id="features"')[0].match(/<article>/g).length,4);
  assert.equal((text.split('id="features"')[1].split('</section>')[0].match(/<article class="domain-card" id=/g)||[]).length,6);
  assert.equal(text.match(/href="\/register"/g).length,4);
  assert.equal(text.match(/href="\/login"/g).length,5);
  for(const page of ['about','terms','privacy','contact'])assert.ok(text.includes('href="/'+page+'"'));
  assert.match(text,/href="\/silentbot\.png" type="image\/png"/);
});

test('registration requires agreement and login exposes both policies',async()=>{
  const script=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
  assert.ok(script.includes('name="agree" required'));
  assert.match(script,/access-legal[^\n]+href="\/terms"[^\n]+href="\/privacy"/);
  assert.ok(script.includes('View Terms of Service'));
  assert.ok(script.includes('Return to Homepage'));
});

test('network and platform sections describe the available actions and index the same anchors',async()=>{
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  const topics=graph.find(n=>n['@type']==='WebPage').mentions;
  assert.deepEqual(topics.map(t=>new URL(t.url).hash),['#network-management','#platforms']);
  const index=await readFile(new URL('../src/backend/company.mjs',import.meta.url),'utf8');
  const [network,platforms]=topics.map(({name,url})=>{
    const hash=new URL(url).hash;
    assert.ok(index.includes('/'+hash));
    assert.ok(html.includes('href="/'+hash+'"'));
    const block=html.split('<section id="'+hash.slice(1)+'"')[1].split('</section>')[0];
    assert.ok(block.replace(/<[^>]*>/g,'').includes(name));
    return block;
  });
  assert.equal((network.match(/<li>/g)||[]).length,4);
  assert.ok(network.includes('href="/dashboard/devices#network"'));
  assert.ok(network.includes('href="/start"'));
  assert.match(network,/comparison only/);
  assert.ok(platforms.includes('href="/dashboard/profiles"'));
  assert.equal((platforms.match(/<h3>/g)||[]).length,4);
  assert.deepEqual([...platforms.matchAll(/<li>([^<]+)<\/li>/g)].map(match=>match[1]),
    ['Facebook','Instagram','TikTok','LinkedIn','X','YouTube','Pinterest','Reddit','Discord','Telegram','WhatsApp',
     'Google Ads','Meta Business','Amazon','eBay','Etsy','Shopify','Stripe','Binance']);
  assert.doesNotMatch(platforms,/href="https?:/);
});
