import assert from "node:assert/strict";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { buildSimulationReportPdf } from "../lib/simulation-report-pdf.ts";
import { PDFDocument } from "pdf-lib";
import fs from "node:fs";
const input={date:"2026-09-22",scenarioName:"Auditoria sintética de margem",destinationUf:"SC",exchange:5.5,freight:1000,insurance:100,storage:2500,otherBrl:500,transportMode:"air",declarationType:"di",companyTaxRegime:"lucro-real",icmsTaxpayer:true,targetMarginPercent:20,items:[
 {itemId:"I1",name:"Tinta industrial",ncm:"32081020",origin:"México",quantity:100,fobUnit:20,weightKg:150,icms:17,ttd:"none",destination:"commercial_resale"},
 {itemId:"I2",name:"Tinta para uso próprio",ncm:"32081020",origin:"México",quantity:50,fobUnit:20,weightKg:75,icms:17,ttd:"none",destination:"use_consumption"}
]};
const result=executeOfficialSimulationV2(input);
assert.ok(result.summary?.landedCostBrl>0);
assert.ok(result.summary.recoverableTaxCreditsBrl>0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} vs ${b}`);
close(result.summary.estimatedProfitBrl,result.items.reduce((sum,item)=>sum+item.commercial.estimatedProfitBrl,0));
close(result.summary.estimatedProfitBrl,result.summary.targetRevenueBrl-result.summary.economicNetCostBrl);
assert.ok(result.summary.estimatedProfitBrl>result.summary.targetRevenueBrl-result.summary.landedCostBrl);
const simple=executeOfficialSimulationV2({...input,companyTaxRegime:"simples-nacional"});
assert.ok(simple.summary);
close(simple.summary.estimatedProfitBrl,simple.summary.targetRevenueBrl-simple.summary.landedCostBrl);
const bytes=await buildSimulationReportPdf({name:input.scenarioName,created_at:"2026-12-13T22:00:00Z",input,result});
assert.ok(bytes.length>3000);
assert.ok((await PDFDocument.load(bytes)).getPageCount()>=1);
if(process.env.PDF_VISUAL_FIXTURE_PATH)fs.writeFileSync(process.env.PDF_VISUAL_FIXTURE_PATH,bytes);
const source=fs.readFileSync("lib/simulation-report-pdf.ts","utf8");
assert.match(source,/BRUTO UNITÁRIO/);
assert.match(source,/LÍQUIDO UNITÁRIO/);
assert.match(source,/BRUTO TOTAL/);
assert.match(source,/LÍQUIDO TOTAL/);
assert.match(source,/landedCostIncludingDefense/);
assert.match(source,/creditAnalysis\?\.totalRecoverableCredits/);
assert.match(source,/commercial\?\.economicNetCostBrl/);
assert.match(source,/Lucro estimado \(antes dos tributos da venda\)/);
console.log("Stage 96: consolidated margin and actual calculation PDF passed.");
