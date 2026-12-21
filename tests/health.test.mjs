import {test} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:net";
import {spawn} from "node:child_process";
import {once} from "node:events";
const fixtureOrigin = "https://staging.example.invalid";

test("closed-by-default web auth routes on loopback", {timeout:30000}, async (t) => {
  const s=createServer();
  s.listen(0,"127.0.0.1");
  await once(s,"listening");
  const {port}=s.address();
  s.close(); await once(s,"close");
  const child=spawn(process.execPath,["dist/server.cjs"],{
    windowsHide:true,stdio:"ignore",env:{PORT:String(port),NODE_ENV:"test",MP_SITE_ORIGIN:fixtureOrigin}
  });
  t.after(async () => {if(child.exitCode===null){const done=once(child,"exit");child.kill();await done;}});
  const base="http://127.0.0.1:"+port;
  let up;
  for(let i=0;i<100&&!up;i++){
    try {up=await fetch(base+"/api/live",{signal:AbortSignal.timeout(400)});}
    catch {await new Promise(r=>setTimeout(r,120));}
  }
  assert.equal(up?.status,200);
  assert.deepEqual(await up.json(),{status:"alive"});
  const auth=await fetch(base+"/api/auth/me");
  assert.equal(auth.status,401);
  const health=await fetch(base+"/api/health");
  assert.equal(health.status,503);
  assert.equal(health.headers.get("cache-control"),"no-store");
  const post=(route, origin=fixtureOrigin)=>fetch(base+route,{method:"POST",
    headers:{"content-type":"application/json",origin},body:"{}"});
  assert.equal((await post("/api/auth/login")).status,400);
  assert.equal((await post("/api/auth/login","https://unrelated.example.invalid")).status,403);
  assert.equal((await post("/api/auth/register")).status,503);
  const missing=await fetch(base+"/api/profiles");
  assert.equal(missing.status,404);
  assert.match(missing.headers.get("content-type"),/application\/json/);
});