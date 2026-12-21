/** Stage 107: no real customer/account, payments or database writes. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { tsImport } from "tsx/esm/api";
import { randomUUID } from "node:crypto";
import { buildSimulationV2Telemetry, emitSimulationV2Telemetry } from "../lib/simulation-v2-observability.ts";
import { createOperationalRequest } from "../lib/operational-request.ts";
import { safeSupportTrace, SUPPORT_TRACE_HEADER, withSupportReference } from "../lib/support-reference.ts";
import { persistOfficialSimulation, SimulationPersistenceError } from "../lib/server-simulation-persistence.ts";

const sensitive="SECRET_CUSTOMER_EXAMPLE_123456789";
const trace=randomUUID();
const events=[];
const originalConsole={info:console.info,warn:console.warn,error:console.error};
for(const level of Object.keys(originalConsole))console[level]=(message,...rest)=>{try{const body=JSON.parse(message);if(body.source==="importafacil"){events.push({level,body});return;}}catch{}originalConsole[level](message,...rest);};
try {
  const malicious=buildSimulationV2Telemetry({startedAtMs:Date.now(),traceId:trace,httpStatus:200,input:{destinationUf:sensitive,items:[{name:sensitive,ncm:"32081020"}]},result:{status:sensitive,engine:sensitive,federalEngine:sensitive,issues:[{code:sensitive,message:sensitive},{code:"federal_attention"}]}});
  assert.equal(malicious.destinationUf,undefined);assert.equal(malicious.status,"unknown");assert.deepEqual(malicious.issueCodes,["unknown_issue","federal_attention"]);assert.equal(malicious.engine,undefined);assert.equal(malicious.federalEngine,undefined);
  assert.ok(!JSON.stringify(malicious).includes(sensitive));
  const fiscal=buildSimulationV2Telemetry({startedAtMs:Date.now(),result:{status:"blocked",issues:[{code:"tax_regime_2027_not_homologated"}]}});
  emitSimulationV2Telemetry(fiscal); assert.equal(events.at(-1).level,"warn");
  emitSimulationV2Telemetry(buildSimulationV2Telemetry({startedAtMs:Date.now(),error:new Error(sensitive)}));assert.equal(events.at(-1).level,"error");assert.ok(!JSON.stringify(events.at(-1)).includes(sensitive));
  const begin=events.length,monitor=createOperationalRequest("simulation.snapshot");
  const response=monitor.finish(Response.json({error:sensitive},{status:504}),{reasonCode:"persistence_timeout",mode:"v2"});
  monitor.finish(response,{reasonCode:"unexpected"});
  assert.equal(events.length,begin+1);assert.equal(events.at(-1).level,"error");assert.equal(events.at(-1).body.traceId,response.headers.get(SUPPORT_TRACE_HEADER));assert.equal(events.at(-1).body.httpStatus,504);assert.equal(events.at(-1).body.reasonCode,"persistence_timeout");assert.equal(response.headers.get("cache-control"),"no-store");assert.ok(!JSON.stringify(events.at(-1)).includes(sensitive));
  assert.match(withSupportReference("Falha.",response.headers),new RegExp(monitor.traceId));
  assert.equal(withSupportReference("Falha.",new Headers({[SUPPORT_TRACE_HEADER]:sensitive})),"Falha.");
  assert.notEqual(createOperationalRequest("simulation.snapshot").traceId,monitor.traceId);

  process.env.NEXT_PUBLIC_SUPABASE_URL="https://fixture.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="synthetic-public-key";
  process.env.SUPABASE_SECRET_KEY="sb_secret_synthetic_not_a_real_key_123";
  const originalFetch=global.fetch;
  let persistenceMode="ok",lastSave,clientCalls=0,historyUnavailable=false,countUnavailable=false;
  const user={id:"fbca6c25-6e67-4783-a9a1-b4fbca8e4ef1",aud:"authenticated",role:"authenticated",email:"fixture@example.invalid",app_metadata:{},user_metadata:{},created_at:"2026-01-01T00:00:00Z"};
  const record={id:"record-fixture",name:sensitive,input:{},result:{total:1},created_at:"2026-12-21T12:00:00Z",server_execution:{source:"official_server"}};
  global.fetch=async(input,options={})=>{
    const u=new URL(typeof input==="string"||input instanceof URL?String(input):input.url);
    assert.equal(u.origin,"https://fixture.invalid","no external request allowed");
    const method=options.method||(input instanceof Request?input.method:"GET");
    if(u.pathname==="/auth/v1/user"){return Response.json(user);}
    if(u.pathname==="/rest/v1/simulations"){
      clientCalls++;
      assert.equal(u.searchParams.get("user_id"),"eq."+user.id);
      if(method==="HEAD"){assert.equal(u.searchParams.get("server_execution"),"not.is.null");return countUnavailable?Response.json({message:sensitive},{status:503}):new Response(null,{status:200,headers:{"content-range":"*/1"}});}
      if(historyUnavailable)return Response.json({message:sensitive},{status:503});
      return Response.json([record]);
    }
    if(u.pathname==="/rest/v1/rpc/save_official_simulation_idempotent"){
      lastSave=JSON.parse(options.body);
      if(persistenceMode==="quota")return Response.json({code:"P0001",message:"simulation_limit_reached"},{status:400});
      if(persistenceMode==="conflict")return Response.json({code:"P0001",message:"idempotency_conflict"},{status:400});
      if(persistenceMode==="timeout")throw new DOMException(sensitive,"TimeoutError");
      if(persistenceMode==="network")throw new Error(sensitive);
      if(persistenceMode==="invalid")return Response.json({garbage:sensitive});
      return Response.json([{id:record.id,created_at:record.created_at,result:lastSave.p_result,execution:lastSave.p_execution,replayed:persistenceMode==="replay"}]);
    }
    throw new Error("Unexpected fixture path");
  };

  try{
    const requestId=randomUUID();
    for(const [kind,code] of [["conflict","idempotency_conflict"],["timeout","persistence_timeout"],["network","persistence_unavailable"],["invalid","persistence_invalid_response"]]){
      persistenceMode=kind;
      await assert.rejects(()=>persistOfficialSimulation(user.id,sensitive,{},{total:1},requestId),error=>error instanceof SimulationPersistenceError&&error.code===code&&!error.message.includes(sensitive));
    }
    persistenceMode="quota";assert.deepEqual(await persistOfficialSimulation(user.id,sensitive,{},{total:1},requestId),{limited:true});
    persistenceMode="replay";assert.equal((await persistOfficialSimulation(user.id,sensitive,{},{total:1},requestId)).replayed,true);assert.equal(lastSave.p_request_id,requestId);

    const simulations=await tsImport("../app/api/simulations/route.ts",import.meta.url);
    const calculate=await tsImport("../app/api/simulation-v2/route.ts",import.meta.url);
    const subscription=await tsImport("../app/api/subscription/route.ts",import.meta.url);
    const headers={Authorization:"Bearer synthetic-token","Content-Type":"application/json",[SUPPORT_TRACE_HEADER]:requestId};
    function check(r,event,status,reason,level){
      assert.equal(r.status,status);
      assert.ok(safeSupportTrace(r.headers.get(SUPPORT_TRACE_HEADER)));
      assert.notEqual(r.headers.get(SUPPORT_TRACE_HEADER),requestId,"never reuse incoming trace/idempotency key");
      assert.equal(r.headers.get("cache-control"),"no-store");
      const last=events.at(-1);assert.equal(last.body.traceId,r.headers.get(SUPPORT_TRACE_HEADER));assert.equal(last.body.event,event);assert.equal(last.body.httpStatus,status);assert.equal(last.level,level);
      if(reason)assert.equal(last.body.reasonCode,reason);
      assert.ok(!JSON.stringify(last).includes(sensitive));
    }
    let r=await simulations.GET(new Request("http://localhost/api/simulations"));check(r,"simulation.history",401,"auth_required_or_expired","warn");assert.equal(clientCalls,0);
    r=await subscription.GET(new Request("http://localhost/api/subscription"));check(r,"billing.subscription",401,"auth_required","warn");
    r=await simulations.GET(new Request("http://localhost/api/simulations?offset=0&limit=100",{headers}));check(r,"simulation.history",200,undefined,"info");const history=await r.json();assert.equal(history.officialCount,1);assert.equal(history.hasMore,false);assert.equal(history.simulations.length,1);
    countUnavailable=true;r=await simulations.GET(new Request("http://localhost/api/simulations?offset=0&limit=100",{headers}));check(r,"simulation.history",200,"quota_count_unavailable","warn");assert.equal((await r.json()).officialCount,null);countUnavailable=false;
    historyUnavailable=true;r=await simulations.GET(new Request("http://localhost/api/simulations",{headers}));check(r,"simulation.history",500,"history_lookup_failed","error");historyUnavailable=false;

    r=await calculate.POST(new Request("http://localhost/api/simulation-v2",{method:"POST",headers,body:"{"}));check(r,"simulation_v2.completed",400,undefined,"warn");assert.deepEqual(events.at(-1).body.issueCodes,["invalid_json"]);
    const input={date:"2026-09-22",destinationUf:"SC",exchange:5.5,freight:1200,insurance:100,storage:3500,otherBrl:0,transportMode:"air",declarationType:"di",additions:1,companyTaxRegime:"lucro-real",icmsTaxpayer:true,items:[{itemId:"ITEM-001",name:sensitive,ncm:"32081020",origin:"México",quantity:1000,weightKg:150,fobUnit:10,icms:17,ttd:"none",destination:"commercial_resale"}]};
    r=await calculate.POST(new Request("http://localhost/api/simulation-v2",{method:"POST",headers,body:JSON.stringify({...input,date:"2027-01-01"})}));check(r,"simulation_v2.completed",200,undefined,"warn");assert.equal((await r.json()).status,"blocked");
    for(const [kind,status,reason,level] of [["ok",200,undefined,"info"],["quota",403,"quota_reached","warn"],["replay",200,undefined,"info"],["conflict",409,"idempotency_conflict","warn"],["timeout",504,"persistence_timeout","error"],["network",503,"persistence_unavailable","error"],["invalid",502,"persistence_invalid_response","error"]]){
      persistenceMode=kind;
      const body={mode:"v2",name:sensitive,input,requestId};
      r=await simulations.POST(new Request("http://localhost/api/simulations",{method:"POST",headers,body:JSON.stringify(body)}));
      check(r,"simulation.snapshot",status,reason,level);assert.equal(lastSave.p_request_id,requestId);
      if(kind==="replay")assert.equal(events.at(-1).body.outcome,"duplicate");
    }
  }finally{global.fetch=originalFetch;}
  assert.ok(!JSON.stringify(events).includes(sensitive));
}finally{Object.assign(console,originalConsole);}
const dashboard=fs.readFileSync("app/dashboard/page.tsx","utf8");
assert.match(dashboard,/fetch\("\/api\/simulations\?offset=0&limit=100"/);
assert.match(dashboard,/dashboardOfficialCount\(records,/);
assert.match(dashboard,/withSupportReference/);
assert.match(fs.readFileSync("app/simulacao-v2/page.tsx","utf8"),/withSupportReference/);
console.log("PASS stage 107: private correlation IDs, allowlisted calculation telemetry, expected fiscal blocks, monitored authenticated history and quota, save/replay/timeout/conflict/unavailable/invalid response, no customer data in logs");
