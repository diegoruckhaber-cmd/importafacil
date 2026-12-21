import assert from "node:assert/strict";
import {restoreSimulationDraft,canDuplicateSimulation,isSimulationRecordId} from "../lib/simulation-v2-draft.ts";
const item={itemId:"ITEM-001",name:"Produto de teste",ncm:"32081020",origin:"México",quantity:1000,weightKg:150,volumeM3:2.5,fobUnit:4.5,icms:17,exporter:"Fornecedor X",iiExCode:"001",ipiExCode:"002",ipiBaseConfirmed:true,iiQuotaConfirmed:false,aeronauticalEligible:true,mercosurEuPreferenceRequested:true,mercosurEuOriginProofConfirmed:false,mercosurEuPreferentialIiRate:8,mercosurEuQuotaRequired:true,ttd:"409",destination:"industrialization",validConcession:true,importEntryInSC:true,industrializationInSC:true,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false,targetMarginPercent:22};
const source={name:"Estudo",input:{scenarioName:"Estudo",date:"2026-09-22",destinationUf:"SC",exchange:5.45,freight:1400,insurance:70,storage:3200,otherBrl:250,transportMode:"air",declarationType:"duimp",additions:2,targetMarginPercent:20,companyTaxRegime:"lucro-real",icmsTaxpayer:false,items:[item,{...item,itemId:"ITEM-004",targetMarginPercent:14,ttd:"410"}]},result:{contract:"importafacil-simulation-v2",summary:{landedCostBrl:12345}},server_execution:{source:"official_server"}};
const original=structuredClone(source);
const draft=restoreSimulationDraft(source);
assert.deepEqual(draft,{name:"Estudo - cópia",date:"2026-09-22",destinationUf:"SC",exchange:5.45,freight:1400,insurance:70,storage:3200,otherBrl:250,transportMode:"air",declarationType:"duimp",additionsOverride:null,margin:20,companyTaxRegime:"lucro-real",icmsTaxpayer:"no",nextItemNumber:5,items:["ITEM-001","ITEM-004"].map((id,i)=>({id,name:item.name,ncm:item.ncm,origin:item.origin,quantity:item.quantity,weightKg:item.weightKg,volumeM3:item.volumeM3,fobUnit:item.fobUnit,icms:item.icms,exporter:item.exporter,iiExCode:item.iiExCode,ipiExCode:item.ipiExCode,ipiBaseConfirmed:true,iiQuotaConfirmed:"no",aeronauticalEligible:"yes",mercosurEuPreferenceRequested:"yes",mercosurEuOriginProofConfirmed:"no",mercosurEuPreferentialIiRate:8,mercosurEuQuotaRequired:"yes",mercosurEuQuotaAvailable:"",mercosurEuVehicleQuotaAuthorized:"",ttd:i?"410":"409",destination:"industrialization",validConcession:true,importEntryInSC:true,industrializationInSC:true,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false,targetMarginPercent:i?14:22}))});
draft.items[0].quantity=2000; assert.deepEqual(source,original);
assert.ok(!("result" in draft)&&!("server_execution" in draft)&&!("id" in draft));
assert.equal(restoreSimulationDraft({...source,name:"a".repeat(500)}).name.length,200);
assert.equal(canDuplicateSimulation(source),true);
assert.equal(isSimulationRecordId("50ebd352-18be-48ec-a484-b175657d65d2"),true);
assert.equal(isSimulationRecordId("invalid"),false);
for(const mutate of [s=>s.server_execution=null,s=>s.result.contract="legacy",s=>s.input.date="2026-02-30",s=>s.input.expenses=[],s=>s.input.items[0].specialRegimeIds=[],s=>s.input.items[1].itemId="ITEM-001",s=>s.input.items[0].itemId="ITEM-01",s=>s.input.exchange="5.45",s=>s.input.items[0].iiQuotaConfirmed="false",s=>s.input.destinationUf="SP",s=>s.input.additions=0,s=>{s.input.additions=3;s.input.additionsMode="auto"},s=>{delete s.input.additions;s.input.additionsMode="manual"},s=>s.input.companyTaxRegime="nao-informado"]){
 const invalid=structuredClone(source); mutate(invalid); assert.equal(canDuplicateSimulation(invalid),false);assert.throws(()=>restoreSimulationDraft(invalid),/incompatíveis/);
}
for(const [count,mode,expected] of [[1,"manual",1],[2,"manual",2],[3,undefined,3],[2,"auto",null]]){
 const adjusted=structuredClone(source);adjusted.input.additions=count;
 if(mode!==undefined)adjusted.input.additionsMode=mode;
 assert.equal(restoreSimulationDraft(adjusted).additionsOverride,expected);
}
const nonSC=structuredClone(source); nonSC.input.destinationUf="SP";nonSC.input.items=nonSC.input.items.map(i=>({...i,ttd:"none",validConcession:false,importEntryInSC:false,industrializationInSC:false,sameNcmPositionAfterFractionation:true,decree2128Prohibited:false}));
assert.equal(restoreSimulationDraft(nonSC).destinationUf,"SP");
console.log("PASS copy full premise mapping, source immutability, fresh identity, ID validation and fail-closed incompatible snapshots");
