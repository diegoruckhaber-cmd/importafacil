/**
 * Regression of the homologated 2026 V2 engine: no new fiscal rule or rate.
 * Scenario intentionally normal (no TTD or preferential treatment), with
 * known calculation from the release audit. Verify that credits never
 * alter the actual customs cash outflow.
 */
import assert from "node:assert/strict";
import {executeOfficialSimulationV2} from "../lib/server-simulation-v2.ts";
const base={scenarioName:"Matriz fiscal 2026 (sintética)",date:"2026-09-22",destinationUf:"SC",exchange:5.5,freight:1200,insurance:100,storage:3500,otherBrl:0,transportMode:"air",declarationType:"di",additions:2,targetMarginPercent:20,icmsTaxpayer:true,items:[
 {itemId:"ITEM-001",name:"Produto 1",ncm:"32081020",origin:"México",quantity:1000,weightKg:150,volumeM3:0,fobUnit:10,icms:17,ttd:"none",targetMarginPercent:20},
 {itemId:"ITEM-002",name:"Produto 2",ncm:"32081020",origin:"México",quantity:1000,weightKg:250,volumeM3:0,fobUnit:10,icms:17,ttd:"none",targetMarginPercent:20}
]};
const regimes=["lucro-real","lucro-presumido","simples-nacional"],applications=["commercial_resale","industrialization","use_consumption"];
const close=(actual,expected,label)=>{assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<0.02,label+": "+actual+" vs "+expected)};
const rows=[];
for(const regime of regimes)for(const application of applications){
 const input={...structuredClone(base),companyTaxRegime:regime};input.items=input.items.map(item=>({...item,destination:application}));
 const result=executeOfficialSimulationV2(input);
 assert.ok(["calculated","alert"].includes(result.status),regime+"/"+application+" status: "+result.status);
 const s=result.summary, label=regime+"/"+application;
 assert.ok(s && s.grossDisbursementBrl>0,label+" gross");
 const first=rows[0]?.result.summary;
 if(first)for(const field of ["grossDisbursementBrl","customsValueBrl","iiBrl","ipiBrl","pisImportBrl","cofinsImportBrl","icmsImportBrl","recoverableTaxCreditsBrl"].filter(x=>x!=="recoverableTaxCreditsBrl"))close(s[field],first[field],label+" "+field);
 const creditable=application!=="use_consumption"&&regime!=="simples-nacional";
 close(s.icmsCreditBrl,creditable?s.icmsImportBrl:0,label+" ICMS credit");
 close(s.ipiCreditBrl,creditable?s.ipiBrl:0,label+" IPI credit");
 close(s.pisImportCreditBrl,creditable&&regime==="lucro-real"?s.pisImportBrl:0,label+" PIS credit");
 close(s.cofinsImportCreditBrl,creditable&&regime==="lucro-real"?s.cofinsImportBrl:0,label+" Cofins credit");
 close(s.recoverableTaxCreditsBrl,s.icmsCreditBrl+s.ipiCreditBrl+s.pisImportCreditBrl+s.cofinsImportCreditBrl,label+" total credits");
 close(s.economicNetCostBrl,s.grossDisbursementBrl-s.recoverableTaxCreditsBrl,label+" net");
 close(s.estimatedProfitBrl,s.targetRevenueBrl-s.economicNetCostBrl,label+" profit");
 rows.push({regime,application,result});
}
const print=rows.map(({regime,application,result:{summary:s,status}})=>({regime,application,status,gross:Number(s.grossDisbursementBrl.toFixed(2)),credits:Number(s.recoverableTaxCreditsBrl.toFixed(2)),net:Number(s.economicNetCostBrl.toFixed(2))}));
console.log("MATRIX_2026 "+JSON.stringify(print));
console.log("PASS 9 scenarios, same import cash taxation, regime/use-specific estimated credits, net cost and margin reconciliation");
