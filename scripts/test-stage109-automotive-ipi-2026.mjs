import assert from "node:assert/strict";
import { calculateAutomotiveIpi2026 as calc, automotiveIpiTreatments } from "../lib/automotive-ipi-2026.ts";
import { resolveFederalTaxes } from "../lib/federal-tax-resolution.ts";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { restoreSimulationDraft } from "../lib/simulation-v2-draft.ts";
const date="2026-12-21";
const criteria={confirmed:true,propulsion:"gasoline",efficiency:"neither",powerKw:120,safety:false,recyclability:"neither"};
const diesel={...criteria,propulsion:"diesel"};
const cases=[
 ["87032210","",true,criteria,14.3],
 ["87032310","",true,criteria,14.3],
 ["87032310","001",false,criteria,17.78],
 ["87032410","",true,criteria,14.3],
 ["87032490","",true,criteria,14.3],
 ["87033310","",true,diesel,19.8],
 ["87033390","",true,diesel,19.8],
 ["87042190","",true,{confirmed:true},0],
 ["87042190","001",false,diesel,6.65],
 ["87042190","002",false,{confirmed:true},6.5],
 ["87043190","",true,criteria,6.4],
 ["87043190","001",false,{confirmed:true},0],
];
for(const [ncm,ex,base,context,rate] of cases){
 const input={ncm,date,ipiExCode:ex,ipiBaseConfirmed:base,automotiveIpi:context};
 const r=resolveFederalTaxes(input);
 assert.equal(r.ipiRate,rate,JSON.stringify(input));
 assert.equal(r.pisImportRate,2.62,ncm);
 assert.equal(r.cofinsImportRate,12.57,ncm);
 assert.equal(r.ipi.status,"resolved",ncm);
 assert.equal(r.ipi.automatic,false);
 assert.ok(r.ipi.legalBasis.includes("12.549/2025"));
 assert.equal(r.ipi.candidates[0].validTo,"2026-12-31");
 assert.equal(resolveFederalTaxes({...input,automotiveIpi:undefined}).ipiRate,null);
 assert.equal(calc(ncm,date,ex,base,context).rate,rate);
}
assert.equal(automotiveIpiTreatments("8703.23.10").length,2);
for(const patch of [{confirmed:undefined},{confirmed:false},{confirmed:"true"},{propulsion:undefined},{propulsion:"diesel"},{propulsion:"electric"},{powerKw:undefined},{powerKw:0},{powerKw:-1},{powerKw:"120"},{powerKw:Infinity},{efficiency:undefined},{efficiency:"both"},{safety:undefined},{safety:"false"},{recyclability:undefined},{recyclability:"item99"}]) {
 assert.equal(calc("87032310",date,"001",false,{...criteria,...patch}).rate,null,JSON.stringify(patch));
}
for(const ncm of ["87032310","87042190","87043190"]) {
 assert.equal(calc(ncm,date,"",false,criteria).rate,null,"EX choice mandatory");
 assert.equal(calc(ncm,date,"001",true,criteria).rate,null,"conflicting EX/base");
 assert.equal(calc(ncm,date,"999",false,criteria).rate,null,"unknown EX");
}
for(const d of ["2025-12-31","2027-01-01","2026-02-30","2026-13-01"]) assert.equal(calc("87032310",d,"001",false,criteria).rate,null,d);
for(const d of ["2026-01-01","2026-12-31"]) assert.equal(resolveFederalTaxes({ncm:"87032310",date:d,ipiExCode:"001",automotiveIpi:criteria}).ipiRate,17.78,d);
for(const [kw,p] of [[55,-2.15],[55.01,-1.75],[66,-1.75],[66.01,-.25],[72,-.25],[72.01,0],[85,0],[85.01,.75],[105,.75],[105.01,1.5],[132,1.5],[132.01,3],[165,3],[165.01,3.5],[200,3.5],[200.01,4],[240,4],[240.01,6.25],[290,6.25],[290.01,6.5]]) assert.equal(calc("87032310",date,"001",false,{...criteria,powerKw:kw}).rate,Number((9.78+6.5+p).toFixed(2)),String(kw));
for(const [kw,p] of [[85,-.25],[85.01,0],[105,0],[105.01,.25],[132,.25],[132.01,.5],[165,.5],[165.01,1],[240,1],[240.01,2],[290,2],[290.01,3]]) assert.equal(calc("87042190",date,"001",false,{...diesel,powerKw:kw}).rate,Number((3.9+2.5+p).toFixed(2)),String(kw));
assert.equal(calc("87032210",date,"",false,{...criteria,propulsion:"ethanol",powerKw:55,efficiency:"item2",safety:true,recyclability:"item17"}).rate,0,"zero floor");
assert.equal(calc("87032310",date,"001",false,{...criteria,efficiency:"item2",safety:true,recyclability:"item17"}).rate,12.78,"all five criteria");
assert.equal(calc("87032310",date,"001",false,{...criteria,efficiency:"item3",recyclability:"item18"}).rate,15.78,"one point levels");
const vehicle={itemId:"ITEM-001",name:"Veículo sintético",ncm:"87032310",origin:"Alemanha",quantity:2,weightKg:3000,volumeM3:0,fobUnit:10000,icms:17,ttd:"none",destination:"commercial_resale",targetMarginPercent:20,exporter:"",iiExCode:"000",iiQuotaConfirmed:false,ipiExCode:"001",ipiBaseConfirmed:false,aeronauticalEligible:false,validConcession:false,importEntryInSC:false,industrializationInSC:false,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false,mercosurEuPreferenceRequested:true,mercosurEuOriginProofConfirmed:true,automotiveIpi:criteria};
const operation={scenarioName:"IPI automotivo sintético",date,destinationUf:"SC",exchange:5,freight:2000,insurance:100,storage:500,otherBrl:0,transportMode:"maritime_long_course",declarationType:"duimp",additions:1,targetMarginPercent:20,icmsTaxpayer:true,companyTaxRegime:"lucro-presumido",items:[vehicle]};
const run=(v)=>executeOfficialSimulationV2({...operation,items:[{...vehicle,...v}]});
const standard=run({mercosurEuVehicleQuotaAuthorized:false});
const quota=run({mercosurEuVehicleQuotaAuthorized:true});
const blocked=run({mercosurEuVehicleQuotaAuthorized:true,automotiveIpi:{...criteria,safety:undefined}});
assert.equal(blocked.summary,null);
assert.equal(blocked.items[0].federal.iiRate,17.5);
assert.equal(blocked.items[0].federal.ipiRate,null);
const close=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<0.02,`${actual} != ${expected}`);
for(const [result,ii] of [[standard,35],[quota,17.5]]){
 assert.ok(result.summary,JSON.stringify(result.issues));
 const s=result.summary;
 assert.equal(result.items[0].federal.iiRate,ii);
 assert.equal(result.items[0].federal.ipiRate,17.78);
 close(s.iiBrl,s.customsValueBrl*ii/100);
 close(s.pisImportBrl,s.customsValueBrl*2.62/100);
 close(s.cofinsImportBrl,s.customsValueBrl*12.57/100);
 close(s.ipiBrl,(s.customsValueBrl+s.iiBrl)*17.78/100);
 close(s.importTaxesBrl,s.iiBrl+s.ipiBrl+s.pisImportBrl+s.cofinsImportBrl+s.icmsImportBrl);
 close(s.economicNetCostBrl,s.grossDisbursementBrl-s.recoverableTaxCreditsBrl);
 assert.ok(result.legalTrace.some(e=>e.treatment==="IPI" && e.validUntil==="2026-12-31" && e.sourceUrl.includes("planalto.gov.br") && e.reason.includes("17.78%")));
}
assert.ok(quota.summary.grossDisbursementBrl<standard.summary.grossDisbursementBrl);
const copy=restoreSimulationDraft({name:"Estudo",input:{...operation,items:[{...vehicle,mercosurEuVehicleQuotaAuthorized:true}]},result:{contract:"importafacil-simulation-v2"},server_execution:{source:"official_server"}});
assert.equal(copy.items[0].automotiveIpi.confirmed,false);
assert.equal(copy.items[0].automotiveIpi.powerKw,120);
assert.equal(copy.items[0].mercosurEuVehicleQuotaAuthorized,"");
console.log("STAGE109_AUTOMOTIVE_IPI "+JSON.stringify({cases:cases.length,standard:{ii:standard.summary.iiBrl,ipi:standard.summary.ipiBrl,gross:standard.summary.grossDisbursementBrl},quota:{ii:quota.summary.iiBrl,ipi:quota.summary.ipiBrl,gross:quota.summary.grossDisbursementBrl}}));
console.log("PASS eight NCMs/12 treatments, five documented criteria, power boundaries, dates, zero floor, no unsafe defaults, V2 integration and copy");
