import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import { buildSimulationReportPdf,reportCurrency,reportNumber } from "../lib/simulation-report-pdf.ts";
assert.equal(reportCurrency(0,"BRL"),"R$ 0,00");
assert.equal(reportCurrency(123.45678,"BRL",4),"R$ 123,4568");
assert.equal(reportCurrency(12.34567,"USD",4),"USD 12,3457");
for(const x of [null,undefined,NaN,Infinity,false,""," ",{}]) {
 assert.equal(reportNumber(x),null);
 assert.equal(reportCurrency(x,"USD"),"A validar");
}
const item=(i)=>({itemId:"ITEM-"+i,name:"Mercadoria industrial "+i,ncm:"32081020",origin:"México",quantity:100+i,calculation:{landedCostIncludingDefense:10000+100*i,taxLines:{icms:{rate:.17},pisImport:{rate:.021},cofinsImport:{rate:.0965}}},creditAnalysis:{application:"commercial_resale",totalRecoverableCredits:i===5?null:2000},commercial:{economicNetCostBrl:i===5?null:8000+100*i,targetSalePricePerUnitBrl:100},federal:{ii:{rate:12.6},ipi:{rate:3.25}}});
const rows=Array.from({length:6},(_,i)=>item(i+1));
const sum=(items)=>items.reduce((acc,r)=>acc+r.calculation.landedCostIncludingDefense,0);
const input={scenarioName:"Estudo executivo - exemplo fictício",date:"2026-12-13",destinationUf:"SC",exchange:5.6853,freight:2000,insurance:300,transportMode:"maritime_long_course",declarationType:"duimp",companyTaxRegime:"lucro-real",targetMarginPercent:20,items:rows.map(r=>({itemId:r.itemId,name:r.name,ncm:r.ncm,quantity:r.quantity,weightKg:r.quantity,destination:"commercial_resale"}))};
const result={status:"alert",operation:{exchange:5.6853,destinationUf:"SC",companyTaxRegime:"lucro-real"},items:rows,summary:{merchandiseBrl:45000,customsValueBrl:58075.99,grossDisbursementBrl:sum(rows),economicNetCostBrl:null,recoverableTaxCreditsBrl:null,iiBrl:1000,ipiBrl:500,pisImportBrl:500,cofinsImportBrl:1000,icmsImportBrl:1000,defenseCommercialBrl:0,siscomexBrl:300,afrmmBrl:400,storageBrl:500,otherExpensesBrl:1000,insuranceBrl:1705.59},attentionPoints:["Exemplo fictício - um item exige validação de créditos."]};
const sim={name:input.scenarioName,input,result,created_at:"2026-12-13T12:00:00Z"};
const bytes=await buildSimulationReportPdf(sim);
assert.ok(bytes.length>3000);
assert.ok((await PDFDocument.load(bytes)).getPageCount()>=2);
const large=Array.from({length:42},(_,i)=>item(i+1));
const multi=await buildSimulationReportPdf({...sim,input:{...input,items:large.map(r=>({itemId:r.itemId,quantity:r.quantity,weightKg:r.quantity}))},result:{...result,items:large,summary:{...result.summary,grossDisbursementBrl:sum(large)}}});
assert.ok((await PDFDocument.load(multi)).getPageCount()>=4);
if(process.env.PDF_MATRIX_FIXTURE_PATH)fs.writeFileSync(process.env.PDF_MATRIX_FIXTURE_PATH,bytes);
if(process.env.PDF_MATRIX_LARGE_PATH)fs.writeFileSync(process.env.PDF_MATRIX_LARGE_PATH,multi);
const source=fs.readFileSync("lib/simulation-report-pdf.ts","utf8");
for(const label of ["BRUTO UNITÁRIO","BRUTO TOTAL","LÍQUIDO UNITÁRIO","LÍQUIDO TOTAL","TOTAL GERAL","DESPESAS DA OPERAÇÃO","LOGÍSTICA","Formação do preço de venda estimado","Detalhamento tributário por mercadoria","Observação:"])assert.ok(source.includes(label),label);
assert.match(source,/reportNumber\(row\.commercial\?\.economicNetCostBrl\)/);
console.log("Stage 102: executive eight-indicator cost matrix, null preservation, six-item and multi-page fixtures passed.");
