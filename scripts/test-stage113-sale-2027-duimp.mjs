import assert from "node:assert/strict";
import {assessImportDeclaration,requiresDuimp,defaultImportDeclaration,estimateDuimpSiscomexFee} from "../lib/import-declaration-period.ts";
import {prepareSale2027CommercialBase as prepare,calculateSale2027Preview as sale,emptySaleCredits} from "../lib/reform-2027-sale-preview.ts";
import {executeOfficialSimulationV2} from "../lib/server-simulation-v2.ts";
import {calculateUnifiedImportSimulation} from "../lib/unified-import-simulation.ts";

for(const d of ["2026-12-10","2026-09-22"]){assert.equal(requiresDuimp(d),false);assert.equal(defaultImportDeclaration(d),"di");assert.equal(assessImportDeclaration(d,"di"),"supported");}
for(const d of ["2026-12-11","2026-12-31","2027-01-01"]){assert.equal(requiresDuimp(d),true);assert.equal(defaultImportDeclaration(d),"duimp");assert.equal(assessImportDeclaration(d,"di"),"di_registration_discontinued");assert.equal(assessImportDeclaration(d,"duimp"),"supported");assert.equal(assessImportDeclaration(d,undefined),"supported");}
assert.equal(requiresDuimp("2026-12-99"),false);
for(const d of ["dsi","wrong",null])assert.equal(assessImportDeclaration("2026-12-11",d),"invalid_declaration");
assert.equal(estimateDuimpSiscomexFee(1),154.23);assert.equal(estimateDuimpSiscomexFee(2),192.79);assert.equal(estimateDuimpSiscomexFee(3),223.64);assert.equal(estimateDuimpSiscomexFee(5),285.34);assert.equal(estimateDuimpSiscomexFee(6)-estimateDuimpSiscomexFee(5)>23.13,true);assert.equal(estimateDuimpSiscomexFee(51),790.4);
for(const n of [0,-1,1.5,NaN,100000])assert.throws(()=>estimateDuimpSiscomexFee(n));
const operation={date:"2026-12-11",destinationUf:"SC",exchange:5.5,declarationType:"di",items:[{itemId:"ITEM-1",ncm:"32081020",origin:"China",quantity:1,fobUnit:100,icms:17,destination:"commercial_resale"}]};
const blocked=executeOfficialSimulationV2(operation);
assert.equal(blocked.status,"blocked");assert.equal(blocked.summary,null);assert.equal(blocked.calculation,null);
assert.ok(blocked.issues.some(x=>x.code==="di_registration_discontinued"));
assert.throws(()=>calculateUnifiedImportSimulation(operation),/11\/12\/2026/);
const future=executeOfficialSimulationV2({...operation,date:"2027-01-02",declarationType:"duimp"});
assert.equal(future.status,"blocked");assert.ok(future.issues.some(x=>x.code==="tax_regime_2027_not_homologated"));
const credits={...Object.fromEntries(Object.keys(emptySaleCredits()).map(k=>[k,"0"])),icms:"10000"};
const input={releaseDate:"2026-12-20",supplyDate:"2027-01-15",ncm:"32081020",modality:"encomenda_resale",scopeConfirmed:true,grossCost:"100000",credits,costConfirmed:true,pricingMode:"target_margin",manualBase:"",targetMargin:"20",icmsOutput:"20000",ipiOutput:"0",outputConfirmed:true};
const r=sale(input);
assert.equal(r.status,"preview");assert.equal(r.official,false);assert.equal(r.netCostBrl,90000);assert.equal(r.baseBrl,112500);assert.equal(r.commercialMarginPercent,20);assert.equal(r.cbsBrl,11700);assert.equal(r.ibsStateBrl,56.25);assert.equal(r.ibsMunicipalBrl,56.25);assert.equal(r.commercialTotalBrl,144312.5);
const manual=sale({...input,modality:"own_resale",pricingMode:"manual",manualBase:"100000",ipiOutput:"5000"});
assert.equal(manual.baseBrl,100000);assert.equal(manual.cbsBrl,10400);assert.equal(manual.ibsBrl,100);assert.equal(manual.commercialTotalBrl,135500);
for(const key of ["costConfirmed","scopeConfirmed","outputConfirmed"]){assert.notEqual(sale({...input,[key]:false}).status,"preview");assert.notEqual(sale({...input,[key]:"true"}).status,"preview");}
for(const d of ["2026-12-31","2028-01-01","2027-02-29",""])assert.notEqual(sale({...input,supplyDate:d}).status,"preview");
assert.equal(sale({...input,releaseDate:"2027-02-01"}).status,"manual_review");
assert.equal(sale({...input,modality:"other"}).status,"manual_review");
assert.equal(sale({...input,ncm:"123"}).status,"requires_input");
assert.equal(sale({...input,credits:{...credits,ibs:""}}).status,"requires_input");
assert.equal(sale({...input,credits:{...credits,cbs:"100000"}}).status,"requires_input");
assert.equal(sale({...input,credits:{...credits,stockCredit:"100"}}).status,"requires_input");
for(const v of ["","1e4","100","-1","1.000,00","NaN","100.001"])assert.notEqual(sale({...input,targetMargin:v}).status,"preview");
for(const v of ["","-1","1e3","1.000,00","10000000001",null,0])assert.notEqual(sale({...input,icmsOutput:v}).status,"preview");
const small=prepare({...input,grossCost:"1.01",credits:Object.fromEntries(Object.keys(credits).map(k=>[k,"0"])),targetMargin:"20"});
assert.equal(small.baseBrl,1.27);
assert.ok(Object.values(emptySaleCredits()).every(v=>v===""));
console.log("PASS stage 113 verified commercial cost, explicit credits, margin target, standard 2027 output taxes, separate ICMS/IPI, invalid inputs and DI cutoff with preserved historical date rules");
