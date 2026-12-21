import assert from "node:assert/strict";
import {estimateSiscomexFee, resolveImportAdditionCount, supportsSiscomexFeeDate} from "../lib/import-declaration-period.ts";
import {resolveImportAdditionalCharges} from "../lib/import-additional-charges.ts";
import {executeOfficialSimulationV2} from "../lib/server-simulation-v2.ts";
import {calculateUnifiedImportSimulation} from "../lib/unified-import-simulation.ts";

for(const [n,fee] of [[1,154.23],[2,192.79],[3,223.64],[5,285.34],[6,308.48],[10,401.04],[11,416.46],[20,555.24],[21,562.95],[50,786.54],[51,790.40]]){
 assert.equal(estimateSiscomexFee(n),fee);
 for(const declarationType of ["di","duimp"]){
  const r=resolveImportAdditionalCharges({date:"2026-09-22",freightBrl:1000,transportMode:"maritime_long_course",declarationType,additions:n,additionsMode:"manual"});
  assert.equal(r.siscomexBrl,fee);assert.equal(r.afrmmBrl,80);assert.equal(r.siscomexEstimate.additions,n);assert.equal(r.siscomexEstimate.mode,"manual");
 }
}
for(const d of ["2021-06-01","2026-09-22","2026-12-31"])assert.equal(supportsSiscomexFeeDate(d),true);
for(const d of ["2021-05-31","2026-02-30","2027-01-01",undefined])assert.equal(supportsSiscomexFeeDate(d),false);
for(const n of [0,-1,1.5,"2",NaN,100000,null]){assert.throws(()=>estimateSiscomexFee(n));assert.equal(resolveImportAdditionCount(2,n,"manual"),null);}
assert.deepEqual(resolveImportAdditionCount(2,undefined,undefined),{count:2,mode:"auto"});
assert.deepEqual(resolveImportAdditionCount(2,1,undefined),{count:1,mode:"manual"});
assert.deepEqual(resolveImportAdditionCount(2,2,"manual"),{count:2,mode:"manual"});
assert.equal(resolveImportAdditionCount(2,3,"auto"),null);
assert.equal(resolveImportAdditionCount(2,undefined,"manual"),null);
assert.equal(resolveImportAdditionCount(2,2,"invalid"),null);
const operation={scenarioName:"Taxa Siscomex",date:"2026-09-22",destinationUf:"SC",exchange:5.5,freight:1200,insurance:100,storage:3500,otherBrl:0,transportMode:"air",declarationType:"di",targetMarginPercent:20,companyTaxRegime:"lucro-real",icmsTaxpayer:true,items:[{itemId:"ITEM-001",name:"Produto 1",ncm:"32081020",origin:"México",quantity:1000,weightKg:150,volumeM3:0,fobUnit:10,icms:17,ttd:"none",destination:"commercial_resale"},{itemId:"ITEM-002",name:"Produto 2",ncm:"32081020",origin:"México",quantity:1000,weightKg:250,volumeM3:0,fobUnit:10,icms:17,ttd:"none",destination:"commercial_resale"}]};
const auto=executeOfficialSimulationV2({...operation,additionsMode:"auto",additions:2});
const manual=executeOfficialSimulationV2({...operation,additionsMode:"manual",additions:1});
assert.ok(auto.summary&&manual.summary);
assert.equal(auto.summary.siscomexBrl,192.79);
assert.equal(manual.summary.siscomexBrl,154.23);
assert.equal(manual.operation.importCharges.siscomexEstimate.validFrom,"2021-06-01");
assert.equal(manual.operation.importCharges.siscomexEstimate.mode,"manual");
assert.equal(manual.legalTrace.filter(t=>t.treatment==="Taxa Siscomex").length,1);
assert.ok(manual.attentionPoints.some(t=>t.includes("quantidade de adições informada")));
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.03,actual+" vs "+expected);
for(const field of ["customsValueBrl","iiBrl","ipiBrl","pisImportBrl","cofinsImportBrl","afrmmBrl"])close(auto.summary[field],manual.summary[field]);
assert.ok(auto.summary.icmsImportBrl>manual.summary.icmsImportBrl);
close(auto.summary.grossDisbursementBrl-manual.summary.grossDisbursementBrl,38.56+auto.summary.icmsImportBrl-manual.summary.icmsImportBrl);
const duimp=executeOfficialSimulationV2({...operation,declarationType:"duimp",additions:1,additionsMode:"manual"});
close(duimp.summary.grossDisbursementBrl,manual.summary.grossDisbursementBrl);
const cutoff=executeOfficialSimulationV2({...operation,date:"2026-12-11",declarationType:"duimp",additions:1,additionsMode:"manual"});
assert.equal(cutoff.summary.siscomexBrl,154.23);
for(const bad of [{additions:0},{additions:1.5},{additions:"1"},{additions:1,additionsMode:"auto"},{additionsMode:"manual"},{date:"2021-05-31"},{date:"2026-12-11"},{date:"2027-01-01",declarationType:"duimp"}]){
 const invalid=executeOfficialSimulationV2({...operation,...bad});assert.equal(invalid.status,"blocked");assert.equal(invalid.summary,null);
 assert.throws(()=>calculateUnifiedImportSimulation({...operation,...bad}));
}
console.log("PASS stage 114 progressive bands, dated DI and DUIMP, manual and automatic additions, legal trace, unchanged federal bases, ICMS/cost reconciliation and invalid-input guards");
