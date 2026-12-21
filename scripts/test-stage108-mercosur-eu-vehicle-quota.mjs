import assert from "node:assert/strict";
import { resolveMercosurEuImportPreference as resolve, isMercosurEuVehicleQuotaNcm, MERCOSUR_EU_VEHICLE_QUOTA_2026 } from "../lib/mercosur-eu-import-preference.ts";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { restoreSimulationDraft } from "../lib/simulation-v2-draft.ts";

const base = { date:"2026-12-21", ncm:"87032310", originCountry:"Alemanha", standardIiRate:35,
 standardIiTreatment:"TEC", preferenceRequested:true, originProofConfirmed:true, vehicleQuotaAuthorized:true, quantity:5 };
const cars=["87032210","87032310","87032410","87032490","87033310","87033390","87042190","87043190"];
const tractors=["87019100","87019200","87019300","87019490","87019590"];
assert.equal(MERCOSUR_EU_VEHICLE_QUOTA_2026,21333);
for (const ncm of [...cars,...tractors]) {
 assert.equal(isMercosurEuVehicleQuotaNcm(ncm),true,ncm);
 const result=resolve({...base,ncm,preferentialIiRate:0});
 assert.equal(result.effectiveIiRate,cars.includes(ncm)?17.5:7,ncm);
 assert.equal(result.appliedPreference,true,ncm);
 assert.equal(result.vehicle15V.sharedQuotaUnits,21333,ncm);
}
assert.equal(resolve({...base,ncm:"8703.23.10"}).effectiveIiRate,17.5);
assert.equal(resolve({...base,standardIiRate:23.7}).effectiveIiRate,11.8,"lesser base then truncation");
assert.equal(resolve({...base,standardIiRate:40}).effectiveIiRate,17.5,"offer rate is lower");
assert.equal(resolve({...base,ncm:"87019100",standardIiRate:12.3}).effectiveIiRate,6.1,"tractor lower NMF");
assert.equal(resolve({...base,date:"2026-05-01"}).effectiveIiRate,17.5);
assert.equal(resolve({...base,date:"2026-12-31"}).effectiveIiRate,17.5);
assert.equal(resolve({...base,quantity:1001}).effectiveIiRate,17.5,"initial company allocation is not a hard lifetime limit");
for (const [label,override] of Object.entries({
 "before agreement":{date:"2026-04-30"},"after quota validity":{date:"2027-01-01"},
 "non EU":{originCountry:"China"},"proof missing":{originProofConfirmed:false},"no request":{preferenceRequested:false},
 "old generic checkbox only":{vehicleQuotaAuthorized:undefined,quotaRequired:true,quotaAvailable:true,preferentialIiRate:0},
 "authorization denied":{vehicleQuotaAuthorized:false,preferentialIiRate:0},
 "contradictory quota":{quotaRequired:false,preferentialIiRate:0},"quota unavailable":{quotaAvailable:false},
 "unconfirmed string":{vehicleQuotaAuthorized:"true"},"fractional units":{quantity:1.5},
 "zero units":{quantity:0},"missing units":{quantity:undefined},"global cap":{quantity:21334},
 "shared cap across items":{quantity:11000,vehicleQuotaTotal:22000},
 "special federal treatment":{standardIiTreatment:"ACE14_AUTOMOTIVE"},
 "unverified NMF":{standardIiTreatment:undefined},
 "hybrid":{ncm:"87034000",preferentialIiRate:0,quotaRequired:false},
 "electric hydrogen uncertainty":{ncm:"87038000",preferentialIiRate:0,quotaRequired:false},
 "not in administered quota":{ncm:"87032100",preferentialIiRate:0,quotaRequired:false},
 "other vehicle category":{ncm:"87041090",preferentialIiRate:0,quotaRequired:false},
})) {
 const result=resolve({...base,...override}); assert.equal(result.appliedPreference,false,label); assert.equal(result.effectiveIiRate,35,label);
}
assert.equal(resolve({...base,ncm:"32081020",preferentialIiRate:8,quotaRequired:false}).effectiveIiRate,8,"non-vehicle manual path retained");

const vehicle={itemId:"ITEM-001",name:"Veículo sintético",ncm:"87032310",origin:"Alemanha",quantity:2,weightKg:3000,volumeM3:0,fobUnit:10000,icms:18,ttd:"none",destination:"commercial_resale",targetMarginPercent:20,exporter:"",iiExCode:"000",iiQuotaConfirmed:false,ipiExCode:"",ipiBaseConfirmed:true,aeronauticalEligible:false,validConcession:false,importEntryInSC:false,industrializationInSC:false,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false,mercosurEuPreferenceRequested:true,mercosurEuOriginProofConfirmed:true};
const operation={scenarioName:"Matriz 15V",date:"2026-12-21",destinationUf:"SP",exchange:5,freight:2000,insurance:100,storage:500,otherBrl:0,transportMode:"maritime_long_course",declarationType:"duimp",additions:1,targetMarginPercent:20,icmsTaxpayer:true,companyTaxRegime:"lucro-real",items:[vehicle]};
const run=(v)=>executeOfficialSimulationV2({...operation,items:[{...vehicle,...v}]});
const normal=run({mercosurEuPreferentialIiRate:0,mercosurEuQuotaRequired:false});
const authorized=run({mercosurEuVehicleQuotaAuthorized:true,mercosurEuPreferentialIiRate:0});
for (const [label,r] of [["normal",normal],["authorized",authorized]]) assert.ok(r.summary && ["calculated","alert"].includes(r.status),label+": "+JSON.stringify(r.issues));
assert.equal(normal.items[0].federal.mercosurEuPreference.appliedPreference,false);
assert.equal(authorized.items[0].federal.mercosurEuPreference.appliedPreference,true);
assert.equal(authorized.items[0].federal.ii.treatment,"MERCOSUR_EU_VEHICLE_15V");
const close=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<0.02,label+": "+a+" vs "+b);
const n=normal.summary, a=authorized.summary;
const expected=Math.floor(Math.min(normal.items[0].federal.iiRate,35)*5+1e-9)/10;
close(authorized.items[0].federal.iiRate,expected,"official rate");
close(a.iiBrl,a.customsValueBrl*expected/100,"II value");
close(n.iiBrl,n.customsValueBrl*normal.items[0].federal.iiRate/100,"normal II");
close(a.importTaxesBrl,a.iiBrl+a.ipiBrl+a.pisImportBrl+a.cofinsImportBrl+a.icmsImportBrl,"tax sum");
close(a.economicNetCostBrl,a.grossDisbursementBrl-a.recoverableTaxCreditsBrl,"economic cost");
assert.ok(a.grossDisbursementBrl<n.grossDisbursementBrl);
assert.ok(authorized.legalTrace.some(e=>e.treatment.includes("15V") && e.validUntil==="2026-12-31" && e.sourceUrl.includes("gov.br")),"15V legal trace");
const many=executeOfficialSimulationV2({...operation,additions:2,items:[{...vehicle,quantity:11000,mercosurEuVehicleQuotaAuthorized:true},{...vehicle,itemId:"ITEM-002",quantity:11000,mercosurEuVehicleQuotaAuthorized:true}]});
assert.ok(many.summary,JSON.stringify(many.issues));
assert.ok(many.items.every(x=>x.federal.mercosurEuPreference.appliedPreference===false),"shared operation cap");
const copy=restoreSimulationDraft({name:"Estudo",input:{...operation,items:[{...vehicle,mercosurEuVehicleQuotaAuthorized:true}]},result:{contract:"importafacil-simulation-v2"},server_execution:{source:"official_server"}});
assert.equal(copy.items[0].mercosurEuVehicleQuotaAuthorized,"","new operation must reconfirm license");
console.log("STAGE108_VEHICLE_15V "+JSON.stringify({normal:{rate:normal.items[0].federal.iiRate,ii:n.iiBrl,gross:n.grossDisbursementBrl},inQuota:{rate:authorized.items[0].federal.iiRate,ii:a.iiBrl,gross:a.grossDisbursementBrl},quotaNcms:13,sharedQuota:21333}));
console.log("PASS 15V: thirteen NCMs, origin, license, date, lesser base, truncation, no manual bypass, cumulative quota guard, V2 and duplication");
