/**
 * Stage 106: cross-layer reconciliation of existing 2026 tax treatments.
 * Preferential II below is a synthetic confirmed input, NOT a tariff opinion.
 * TTD deferral is the explicitly parametrized engine case, not a certification
 * of any company's concessive act or of subsequent-output tax.
 */
import assert from "node:assert/strict";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { resolveDefenseCommercial } from "../lib/defesa-comercial-resolver.ts";
import { listDefenseCommercialExporters } from "../lib/defesa-comercial-p0-registry.ts";
import { assessImportTaxDate } from "../lib/import-tax-period.ts";
import { resolveMercosurEuImportPreference } from "../lib/mercosur-eu-import-preference.ts";
import { restoreSimulationDraft } from "../lib/simulation-v2-draft.ts";
const item={itemId:"ITEM-001",name:"Produto sintético",ncm:"32081020",origin:"México",quantity:1000,weightKg:150,volumeM3:0,fobUnit:10,icms:17,ttd:"none",destination:"commercial_resale",targetMarginPercent:20};
const base={scenarioName:"Matriz tratamentos 2026",date:"2026-09-22",destinationUf:"SC",exchange:5.5,freight:1200,insurance:100,storage:3500,otherBrl:0,transportMode:"air",declarationType:"di",additions:1,targetMarginPercent:20,icmsTaxpayer:true,companyTaxRegime:"lucro-real",items:[item]};
const close=(actual,expected,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<0.02,label+": "+actual+" vs "+expected);
const run=(override={},operation={})=>executeOfficialSimulationV2({...structuredClone(base),...operation,items:[{...item,...override}]});
const final=(r,label)=>assert.ok(["calculated","alert"].includes(r.status)&&r.summary,label+": "+r.status+" "+JSON.stringify(r.issues));
function reconcile(r,label){
 const s=r.summary;assert.ok(s,label+" summary");
 close(s.importTaxesBrl,s.iiBrl+s.ipiBrl+s.pisImportBrl+s.cofinsImportBrl+s.icmsImportBrl,label+" tax sum");
 close(s.grossDisbursementBrl,s.customsValueBrl+s.importTaxesBrl+s.defenseCommercialBrl+s.customsChargesBrl+s.storageBrl+s.otherExpensesBrl,label+" gross");
 close(s.recoverableTaxCreditsBrl,s.icmsCreditBrl+s.ipiCreditBrl+s.pisImportCreditBrl+s.cofinsImportCreditBrl,label+" credit sum");
 close(s.economicNetCostBrl,s.grossDisbursementBrl-s.recoverableTaxCreditsBrl,label+" net");
}
const normal=run(); final(normal,"normal"); reconcile(normal,"normal");
const n=normal.summary; assert.ok(n.icmsImportBrl>0);
const ttdRows=[];
for(const ttd of ["409","410"]){
 const params={ttd,validConcession:true,importEntryInSC:true,sameNcmPositionAfterFractionation:true};
 const r=run(params);final(r,"TTD "+ttd);reconcile(r,"TTD "+ttd);
 const s=r.summary,c=r.items[0].calculation;
 close(c.normalImportICMS,n.icmsImportBrl,"normal ICMS preserved");
 close(c.taxLines.icms.calculated,n.icmsImportBrl,"theoretical tax retained");
 for(const key of ["value","due","payable"])close(c.taxLines.icms[key],0,"effective "+key);
 close(c.icmsImportEffectiveRate,0,"effective rate");
 close(c.taxLines.icms.displayRate,0,"display rate");
 close(s.icmsImportBrl,0,"summary effective ICMS");
 close(s.icmsCreditBrl,0,"no credit on deferred import ICMS");
 close(s.icmsImportSavingsBrl,n.icmsImportBrl,"savings");
 close(n.grossDisbursementBrl-s.grossDisbursementBrl,n.icmsImportBrl,"gross decrease");
 close(s.economicNetCostBrl,n.economicNetCostBrl,"no double benefit");
 for(const f of ["iiBrl","ipiBrl","pisImportBrl","cofinsImportBrl"])close(s[f],n[f],"federal tax unchanged: "+f);
 const noEntry=run({...params,importEntryInSC:false});
 assert.equal(noEntry.status,"requires_input");
 assert.equal(noEntry.items[0].sc.benefitDecision,"conditional");
 close(noEntry.summary.icmsImportSavingsBrl,0,"no reduction with entry unresolved");
 close(noEntry.summary.icmsImportBrl,n.icmsImportBrl,"normal ICMS with entry unresolved");
 for(const forbidden of [{validConcession:false},{destination:"use_consumption"},{decree2128Prohibited:true}]){
  const deny=run({...params,...forbidden});
  assert.equal(deny.status,"blocked");assert.equal(deny.summary,null);
 }
 ttdRows.push({ttd,gross:s.grossDisbursementBrl,net:s.economicNetCostBrl,icms:s.icmsImportBrl,credit:s.icmsCreditBrl,normalICMS:c.normalImportICMS});
}
const mixed=executeOfficialSimulationV2({...base,additions:2,items:[item,{...item,itemId:"ITEM-002",ttd:"409",validConcession:true,importEntryInSC:true,sameNcmPositionAfterFractionation:true}]});
final(mixed,"mixed");reconcile(mixed,"mixed");close(mixed.summary.icmsImportBrl,mixed.items[0].calculation.normalImportICMS,"only normal item contributes ICMS");close(mixed.summary.icmsCreditBrl,mixed.summary.icmsImportBrl,"only actual normal tax credited");
const eu=run({origin:"Alemanha"});final(eu,"EU normal");const regular=eu.summary;assert.ok(regular.iiBrl>0);
const rate=eu.items[0].federal.iiRate/2;
const confirmed={origin:"Alemanha",mercosurEuPreferenceRequested:true,mercosurEuOriginProofConfirmed:true,mercosurEuPreferentialIiRate:rate,mercosurEuQuotaRequired:false};
const pref=run(confirmed); final(pref,"EU preference");reconcile(pref,"EU preference");
assert.equal(pref.items[0].federal.mercosurEuPreference.appliedPreference,true);
close(pref.summary.iiBrl,regular.iiBrl/2,"confirmed synthetic reduced II");
assert.ok(pref.summary.grossDisbursementBrl<regular.grossDisbursementBrl);
for(const [label,problem] of [
 ["no proof",{mercosurEuOriginProofConfirmed:false}],
 ["quota unknown",{mercosurEuQuotaRequired:undefined}],
 ["quota unavailable",{mercosurEuQuotaRequired:true,mercosurEuQuotaAvailable:false}],
 ["rate missing",{mercosurEuPreferentialIiRate:undefined}],
 ["rate null",{mercosurEuPreferentialIiRate:null}],
 ["rate blank",{mercosurEuPreferentialIiRate:""}],
 ["non EU",{origin:"México"}],
]){
 const r=run({...confirmed,...problem});final(r,label);reconcile(r,label);
 assert.equal(r.items[0].federal.mercosurEuPreference.appliedPreference,false,label);
 close(r.summary.iiBrl,regular.iiBrl,label+" normal II");
}
const quota=run({...confirmed,mercosurEuQuotaRequired:true,mercosurEuQuotaAvailable:true});final(quota,"quota confirmed");close(quota.summary.iiBrl,pref.summary.iiBrl,"quota confirmed");
const explicitZero=run({...confirmed,mercosurEuPreferentialIiRate:0});final(explicitZero,"explicit zero");close(explicitZero.summary.iiBrl,0,"explicit confirmed zero only");
assert.equal(resolveMercosurEuImportPreference({date:"2026-04-30",ncm:item.ncm,originCountry:"Alemanha",standardIiRate:10,preferenceRequested:true,originProofConfirmed:true,quotaRequired:false,preferentialIiRate:0}).appliedPreference,false);
const opts=listDefenseCommercialExporters("29051300","Estados Unidos da América","2026-09-22").options;
const specific=opts.find(x=>x.rate===9.8 && x.unit==="AD_VALOREM");
assert.ok(specific,"official catalog specific exporter");
const defInput={ncm:"29051300",origin:"Estados Unidos da América",importDate:"2026-09-22",customsValueBrl:100000,exchangeRate:5.5};
const ad=resolveDefenseCommercial({...defInput,exporter:specific.exporter});
assert.equal(ad.status,"identified");close(ad.amountBrl,9800,"specific ad valorem");
const residual=resolveDefenseCommercial(defInput);assert.equal(residual.status,"identified");close(residual.amountBrl,28400,"residual ad valorem");
assert.equal(resolveDefenseCommercial({...defInput,origin:"México"}).status,"not_applicable");
const ambiguous=resolveDefenseCommercial({...defInput,ncm:"70071900",origin:"China"});assert.equal(ambiguous.status,"requires_input");assert.equal(ambiguous.amountBrl,undefined);
const adItem={ncm:"29051300",origin:"Estados Unidos da América",exporter:specific.exporter,ipiBaseConfirmed:true};
const adV2=run(adItem);final(adV2,"antidumping V2");reconcile(adV2,"antidumping V2");
close(adV2.summary.defenseCommercialBrl,adV2.summary.customsValueBrl*0.098,"defense in V2 gross");
close(adV2.items[0].calculation.landedCostIncludingDefense-adV2.items[0].calculation.landedCostAfterBenefit,adV2.summary.defenseCommercialBrl,"defense added once");
const residualV2=run({...adItem,exporter:undefined});final(residualV2,"antidumping residual V2");reconcile(residualV2,"antidumping residual V2");close(residualV2.summary.defenseCommercialBrl,residualV2.summary.customsValueBrl*0.284,"residual defense in V2 gross");
for(const date of ["2027-01-01","2027-02-28","2027-03-01","2028-01-01"]){
 assert.equal(assessImportTaxDate(date),"tax_regime_2027_not_homologated");
 const r=run({}, {date});assert.equal(r.status,"blocked");assert.equal(r.summary,null);assert.equal(r.calculation,null);assert.ok(r.issues.some(x=>x.code==="tax_regime_2027_not_homologated"));
}
assert.equal(assessImportTaxDate("2026-12-31"),"supported");
assert.equal(assessImportTaxDate("2026-02-30"),"invalid_date");
const invalid=run({}, {date:"2026-02-30"});assert.equal(invalid.status,"blocked");assert.equal(invalid.summary,null);
const copyItem={...item,exporter:"",iiExCode:"",ipiExCode:"",ipiBaseConfirmed:false,validConcession:false,importEntryInSC:true,industrializationInSC:false,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false};
const copy=restoreSimulationDraft({name:"Teste",input:{...base,items:[copyItem]},result:{contract:"importafacil-simulation-v2"},server_execution:{source:"official_server"}});
assert.equal(copy.items[0].mercosurEuPreferentialIiRate,null,"missing rate remains missing on duplicate");
console.log("STAGE106_MATRIX "+JSON.stringify({normal:{gross:n.grossDisbursementBrl,net:n.economicNetCostBrl,icms:n.icmsImportBrl,credit:n.icmsCreditBrl},ttd:ttdRows,eu:{normalII:regular.iiBrl,syntheticConfirmedII:pref.summary.iiBrl},defense:{specific:adV2.summary.defenseCommercialBrl,residual:residualV2.summary.defenseCommercialBrl}}));
console.log("PASS stage 106: ICMS reconciliation, explicit preference inputs, commercial defense and 2027 date guard");
