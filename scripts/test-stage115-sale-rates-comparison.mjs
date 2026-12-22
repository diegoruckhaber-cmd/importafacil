import assert from "node:assert/strict";
import {calculateSale2027Preview as sale,calculateSale2026Comparison as compare,emptySaleCredits,emptySaleRateOutput,emptySaleComparison2026} from "../lib/reform-2027-sale-preview.ts";
const credits={...Object.fromEntries(Object.keys(emptySaleCredits()).map(k=>[k,"0"])),icms:"10000"};
const rateOutput={sourceUf:"SC",destinationUf:"SP",icmsRate:"12",ipiRate:"5",icmsConsumptionTreatment:"include",legalReference:"Hipótese sintética, não orientação fiscal real",ordinaryB2BConfirmed:true};
const input={releaseDate:"2026-12-20",supplyDate:"2027-01-15",ncm:"32081020",modality:"encomenda_resale",scopeConfirmed:true,grossCost:"100000",credits,costConfirmed:true,pricingMode:"target_margin",manualBase:"",targetMargin:"20",icmsOutput:"20000",ipiOutput:"0",outputConfirmed:true,outputMode:"rates",rateOutput};
const r=sale(input);
assert.equal(r.status,"preview");assert.equal(r.official,false);
assert.equal(r.baseBrl,112500);assert.equal(r.netCostBrl,90000);assert.equal(r.commercialMarginPercent,20);
assert.equal(r.cbsBrl,11700);assert.equal(r.ibsBrl,112.5);
assert.equal(r.icmsBaseBrl,141264.20);assert.equal(r.icmsOutputBrl,16951.70);
assert.equal(r.ipiBaseBrl,129451.70);assert.equal(r.ipiOutputBrl,6472.59);
assert.equal(r.commercialTotalBrl,147736.79);assert.equal(r.saleTaxesBrl,35236.79);
assert.equal(r.icmsConsumptionTreatment,"include");assert.equal(r.legalReference,rateOutput.legalReference);
const e=sale({...input,rateOutput:{...rateOutput,icmsConsumptionTreatment:"exclude"}});
assert.equal(e.status,"preview");assert.equal(e.icmsBaseBrl,127840.91);assert.equal(e.icmsOutputBrl,15340.91);assert.equal(e.ipiBaseBrl,127840.91);assert.equal(e.ipiOutputBrl,6392.05);assert.equal(e.commercialTotalBrl,146045.46);assert.equal(e.cbsBrl,r.cbsBrl);
const zero=sale({...input,rateOutput:{...rateOutput,icmsRate:"0",ipiRate:"0"}});
assert.equal(zero.commercialTotalBrl,124312.50);assert.equal(zero.icmsOutputBrl,0);assert.equal(zero.ipiOutputBrl,0);
const manual=sale({...input,outputMode:"amounts"});assert.equal(manual.commercialTotalBrl,144312.5);assert.equal(manual.icmsBaseBrl,null);assert.equal(manual.outputMode,"amounts");
assert.deepEqual(sale({...input,outputMode:undefined}),manual);
for(const bad of [{icmsConsumptionTreatment:""},{icmsConsumptionTreatment:"unknown"},{ordinaryB2BConfirmed:false},{ordinaryB2BConfirmed:"true"},{sourceUf:"XX"},{destinationUf:""},{legalReference:" "},{legalReference:"a".repeat(301)},{icmsRate:"100"},{icmsRate:""},{icmsRate:"12.001"},{icmsRate:"1e1"},{icmsRate:12},{ipiRate:"-1"},{ipiRate:"101"},{ipiRate:""}]){
 assert.notEqual(sale({...input,rateOutput:{...rateOutput,...bad}}).status,"preview",JSON.stringify(bad));
}
assert.notEqual(sale({...input,rateOutput:undefined}).status,"preview");
assert.notEqual(sale({...input,outputConfirmed:false}).status,"preview");
assert.notEqual(sale({...input,outputMode:"fake"}).status,"preview");
assert.notEqual(sale({...input,pricingMode:"manual",manualBase:"10000000000",rateOutput:{...rateOutput,icmsRate:"99.99"}}).status,"preview");
const c26={referenceDate:"2026-12-20",icmsRate:"12",ipiRate:"5",pisRate:"1.65",cofinsRate:"7.60",confirmed:true};
const c=compare(c26,r);
assert.equal(c.status,"comparison");assert.equal(c.official,false);
assert.equal(c.baseBrl,112500);assert.equal(c.pisCofinsBaseBrl,123966.94);assert.equal(c.pisBrl,2045.45);assert.equal(c.cofinsBrl,9421.49);
assert.equal(c.icmsBaseBrl,140871.52);assert.equal(c.icmsBrl,16904.58);assert.equal(c.ipiBrl,7043.58);
assert.equal(c.commercialTotalBrl,147915.10);assert.equal(c.saleTaxesBrl,35415.10);assert.equal(c.deltaTotalBrl,-178.31);
assert.equal(compare(c26,e).deltaTotalBrl,-1869.64);
for(const bad of [{referenceDate:"2027-01-01"},{referenceDate:"2026-02-29"},{confirmed:false},{confirmed:"true"},{pisRate:""},{cofinsRate:"50"},{pisRate:"25",cofinsRate:"25"},{icmsRate:"-2"},{ipiRate:"101"}])assert.notEqual(compare({...c26,...bad},r).status,"comparison",JSON.stringify(bad));
assert.notEqual(compare(c26,{status:"requires_input",official:false,issues:[]}).status,"comparison");
const smallCredits=Object.fromEntries(Object.keys(emptySaleCredits()).map(k=>[k,"0"]));
// Cent conservation for 1001 small lots, including simultaneous rounding of PIS/Cofins.
const cents=n=>Math.round(n*100);
for(let n=1;n<=1001;n++){
 const small=sale({...input,credits:smallCredits,grossCost:(n/100).toFixed(2),pricingMode:"manual",manualBase:(n/100).toFixed(2)});
 assert.equal(small.status,"preview");
 const prior=compare(c26,small);assert.equal(prior.status,"comparison");
 assert.equal(cents(prior.commercialTotalBrl)-cents(prior.saleTaxesBrl),n);
 assert.equal(cents(prior.pisCofinsBaseBrl)-cents(prior.pisBrl)-cents(prior.cofinsBrl),n);
 assert.equal(cents(small.commercialTotalBrl)-cents(small.saleTaxesBrl),n);
}
assert.equal(emptySaleRateOutput().icmsConsumptionTreatment,"");
assert.equal(emptySaleComparison2026().confirmed,false);
console.log("PASS stage 115 two ICMS base hypotheses, confirmed IPI, unbiased 2026 comparator, 1001 cent reconciliations, legacy manual mode and all validation gates");
