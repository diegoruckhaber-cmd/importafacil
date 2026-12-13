import assert from "node:assert/strict";
import fs from "node:fs";
import { persistOfficialSimulation } from "../lib/server-simulation-persistence.ts";

const priorFetch=globalThis.fetch;
const priorUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
const priorKey=process.env.SUPABASE_SECRET_KEY;
process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.supabase.co";
process.env.SUPABASE_SECRET_KEY="sb_secret_fixture_not_real";
const requestId="3b66add2-47c6-49df-a6e6-41a6935822cc";
let calls=0;
try {
  globalThis.fetch=async (url,options)=>{
    assert.ok(String(url).endsWith("/rpc/save_official_simulation_idempotent"));
    const body=JSON.parse(options.body);
    assert.equal(body.p_request_id,requestId);
    assert.equal(body.p_mode,"v2");
    assert.equal(body.p_execution.source,"official_server");
    calls++;
    return Response.json([{id:"saved-id",created_at:"2026-12-13",result:{canonical:true},execution:{id:"original-execution"},replayed:calls>1}]);
  };
  const first=await persistOfficialSimulation("test-user","Test",{a:1},{temporary:1},requestId,"v2");
  const retry=await persistOfficialSimulation("test-user","Test",{a:1},{temporary:2},requestId,"v2");
  assert.equal(first.id,retry.id);
  assert.deepEqual(retry.result,{canonical:true});
  assert.deepEqual(retry.execution,{id:"original-execution"});
  assert.equal(retry.replayed,true);
  globalThis.fetch=async()=>Response.json({code:"P0001",message:"idempotency_conflict"},{status:400});
  await assert.rejects(persistOfficialSimulation("test-user","Test",{a:2},{},requestId,"v2"),/chave de salvamento/);
  globalThis.fetch=async()=>Response.json({code:"P0001",message:"simulation_limit_reached"},{status:400});
  assert.equal((await persistOfficialSimulation("test-user","Test",{a:1},{},requestId,"v2")).limited,true);
} finally {
  globalThis.fetch=priorFetch;
  if(priorUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=priorUrl;
  if(priorKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=priorKey;
}
const sql=fs.readFileSync("docs/sql/save-official-simulation-idempotent.sql","utf8");
assert.match(sql,/for update/i);
assert.match(sql,/s.user_id=p_user_id/);
assert.match(sql,/existing.input is distinct from p_input/);
assert.match(sql,/security invoker/i);
assert.match(sql,/from public,anon,authenticated/i);
const page=fs.readFileSync("app/simulacao-v2/page.tsx","utf8");
assert.match(page,/pendingSave.current/);
assert.match(page,/sessionStorage.setItem\(storageKey, requestId\)/);
assert.match(page,/saveInFlight.current/);
console.log("Stage 95: idempotent persistence response and retry contract passed.");
