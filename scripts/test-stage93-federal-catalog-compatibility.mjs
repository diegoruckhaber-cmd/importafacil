import assert from "node:assert/strict";
import { resolveFederalTaxesFromSnapshot as resolve } from "../lib/federal-tax-resolution.ts";
const ncm="29225099";
const base=[
  {tax:"II",kind:"BRAZIL_APPLIED",ncm,rate:14},
  {tax:"IPI",kind:"TIPI",ncm,rate:5,taxTreatment:"RATE"},
  {tax:"IPI",kind:"TIPI",ncm,rate:0,exCode:"Ex 01",taxTreatment:"RATE"},
];
const snapshot=(records)=>({schemaVersion:4,publicationStatus:"test",sources:{},records});
const input={ncm,date:"2026-12-13",ipiBaseConfirmed:true};
const special={tax:"II",kind:"LETEC_PLUS",ncm,rate:10.8,validFrom:"2026-11-10",validTo:"2027-11-09"};
assert.equal(resolve({...input,ipiExCode:"001"},snapshot(base)).ipiRate,0);
assert.equal(resolve({...input,ipiExCode:"Ex 01"},snapshot(base)).ipiRate,0);
assert.equal(resolve({...input,ipiExCode:"999"},snapshot(base)).ipi.status,"requires_input");
assert.equal(resolve(input,snapshot([...base,special])).iiRate,10.8);
assert.equal(resolve({...input,date:"2026-11-09"},snapshot([...base,special])).iiRate,14);
assert.equal(resolve({...input,date:"2027-11-10"},snapshot([...base,special])).iiRate,14);
assert.equal(resolve({...input,iiQuotaConfirmed:true},snapshot([...base,{...special,quota:100}])).ii.status,"requires_input");
assert.equal(resolve(input,snapshot([...base,special,{...special,rate:20}])).ii.status,"requires_input");
assert.equal(resolve(input,snapshot([...base,{...special,exCode:"002",rate:0}])).ii.status,"requires_input");
assert.equal(resolve({...input,iiExCode:"002"},snapshot([...base,{...special,exCode:"002",rate:0}])).iiRate,0);
assert.equal(resolve(input,snapshot([...base,{tax:"IPI",kind:"TIPI",ncm,exCode:"002",rate:300}])).ipi.status,"requires_input");
console.log("Stage 93: federal catalog compatibility and fail-closed special treatments passed.");
