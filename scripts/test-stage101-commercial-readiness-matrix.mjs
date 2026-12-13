import assert from "node:assert/strict";
import fs from "node:fs";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { getReleaseScope } from "../lib/release-scope.ts";
const base={date:"2026-09-22",scenarioName:"Matriz sintética",destinationUf:"SC",exchange:5.5,freight:1000,insurance:100,storage:2500,otherBrl:500,transportMode:"air",declarationType:"di",icmsTaxpayer:true,targetMarginPercent:20,items:[{itemId:"I1",name:"Tinta industrial",ncm:"32081020",origin:"México",quantity:100,fobUnit:20,weightKg:150,icms:17,ttd:"none"}]};
const results=[];
for(const regime of ["lucro-real","lucro-presumido","simples-nacional"]){
 for(const destination of ["commercial_resale","industrialization","use_consumption"]){
  const r=executeOfficialSimulationV2({...base,companyTaxRegime:regime,items:[{...base.items[0],destination}]});
  assert.ok(r.summary?.landedCostBrl>0,regime+" "+destination);
  assert.ok(r.summary.recoverableTaxCreditsBrl>=0);
  assert.ok(Math.abs(r.summary.landedCostBrl-r.summary.recoverableTaxCreditsBrl-r.summary.economicNetCostBrl)<0.01);
  assert.ok(Math.abs(r.summary.targetRevenueBrl-r.summary.economicNetCostBrl-r.summary.estimatedProfitBrl)<0.01);
  if(regime==="simples-nacional"||destination==="use_consumption")assert.equal(r.summary.recoverableTaxCreditsBrl,0);
  results.push({regime,destination,gross:r.summary.landedCostBrl,credits:r.summary.recoverableTaxCreditsBrl,net:r.summary.economicNetCostBrl});
 }
}
assert.equal(results.length,9);
console.log("MATRIX",JSON.stringify(results));
const blocked=executeOfficialSimulationV2({...base,date:"2027-01-01",companyTaxRegime:"lucro-real"});
assert.equal(blocked.summary,null);
assert.equal(blocked.status,"blocked");
const scope=getReleaseScope();
assert.equal(scope.unrestrictedCommercial.certificationStatus,"blocked_by_certification");
assert.equal(scope.unrestrictedCommercial.commercialLaunchAuthorized,false);
const checkout=fs.readFileSync("app/api/checkout/route.ts","utf8");
assert.match(checkout,/profileError \|\| !profile/);
assert.match(checkout,/\["active","trialing","past_due","unpaid","incomplete","paused"\]/);
assert.ok(checkout.indexOf("profileError || !profile")<checkout.indexOf("https://api.stripe.com/v1/checkout/sessions"));
const upgrade=fs.readFileSync("app/upgrade/page.tsx","utf8");
assert.match(upgrade,/!ready\|\|!verified/);
assert.match(upgrade,/finally\{setLoading\(false\)\}/);
assert.match(upgrade,/finally\{setPortalLoading\(false\)\}/);
console.log("Stage 101: 9-case credit matrix, billing fail-closed and commercial certification passed.");
