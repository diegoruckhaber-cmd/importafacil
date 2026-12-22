/** Stage 116: independent hypothetical import and sale in each fiscal year. Never an official simulation. */
import {calculateReform2027ImportPreview,emptyReform2027Amounts,type Reform2027PreviewInput} from "./reform-2027-import-preview.ts";
import {prepareSale2027CommercialBase,calculateSale2026AtBase,calculateSale2027Preview,emptySaleComparison2026,emptySaleRateOutput,type SaleComparison2026Input,type SaleRateOutputInput,type SalePreviewInput} from "./reform-2027-sale-preview.ts";
const MAX=1_000_000_000_000;
const rounded=(value:unknown):number|null=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=MAX/100?Math.round(value*100):null;
function cents(value:unknown):number|null{
 if(typeof value!=="string"||!/^\d{1,11}(?:[,.]\d{1,2})?$/.test(value.trim()))return null;
 const [whole,decimal=""]=value.trim().split(/[,.]/);const n=Number(whole)*100+Number(decimal.padEnd(2,"0"));
 return Number.isSafeInteger(n)&&n<=MAX?n:null;
}
const date=(v:unknown,year:string):v is string=>typeof v==="string"&&new RegExp("^"+year+"-\\d{2}-\\d{2}$").test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const brl=(v:number)=>(v/100).toFixed(2);
export type ComparisonSource={
 name:string;ncm:string;quantity:number;origin:string;uf:string;registrationDate:string;regime:string;
 grossBrl:number;netBrl:number;creditBrl:number;
 credits:{icms:number;ipi:number;pis:number;cofins:number};
 taxes:{ii:number;ipi:number;icms:number;pis:number;cofins:number};
};
export function deriveComparisonSource(raw:unknown,application:unknown):ComparisonSource|null{
 if(!raw||typeof raw!=="object"||application!=="commercial_resale")return null;
 // Validate the V2 result shape at the client boundary. No persisted/partial data.
 const v=raw as Record<string,any>,s=v.summary,o=v.operation,i=v.items?.[0],c=v.completion;
 if(v.contract!=="importafacil-simulation-v2"||!["calculated","alert"].includes(v.status)||!c||c.consolidatedAvailable!==true||c.totalItems!==1||c.completedItems!==1||c.pendingItems!==0||!Array.isArray(v.items)||v.items.length!==1||!i||!["calculated","alert"].includes(i.status)||!Array.isArray(v.issues)||v.issues.some((issue:any)=>!issue||["blocking","validation"].includes(issue.level))||!s||!o||s.economicCostStatus!=="calculated"||!date(o.date,"2026")||!["lucro-real","lucro-presumido"].includes(o.companyTaxRegime)||typeof i.ncm!=="string"||!/^\d{8}$/.test(i.ncm)||typeof i.quantity!=="number"||!Number.isFinite(i.quantity)||i.quantity<=0||typeof i.origin!=="string"||typeof o.destinationUf!=="string")return null;
 const gross=rounded(s.grossDisbursementBrl),reportedNet=rounded(s.economicNetCostBrl),reportedCredit=rounded(s.recoverableTaxCreditsBrl);
 const taxKeys=["iiBrl","ipiBrl","icmsImportBrl","pisImportBrl","cofinsImportBrl"] as const;
 const creditKeys=["icmsCreditBrl","ipiCreditBrl","pisImportCreditBrl","cofinsImportCreditBrl"] as const;
 const taxes=taxKeys.map(k=>rounded(s[k])),credits=creditKeys.map(k=>rounded(s[k]));
 if(gross===null||gross<=0||reportedNet===null||reportedNet<=0||reportedCredit===null||taxes.some(n=>n===null)||credits.some(n=>n===null))return null;
 const [ii,ipi,icms,pis,cofins]=taxes as number[],[ci,cp,cpi,cc]=credits as number[];
 if(ci>icms||cp>ipi||cpi>pis||cc>cofins)return null;
 const credit=ci+cp+cpi+cc,net=gross-credit;
 if(net<=0||Math.abs(credit-reportedCredit)>2||Math.abs(net-reportedNet)>3)return null;
 return {name:String(i.name??"Item"),ncm:i.ncm,quantity:i.quantity,origin:i.origin,uf:o.destinationUf,registrationDate:o.date,regime:o.companyTaxRegime,grossBrl:gross/100,netBrl:net/100,creditBrl:credit/100,credits:{icms:ci/100,ipi:cp/100,pis:cpi/100,cofins:cc/100},taxes:{ii:ii/100,ipi:ipi/100,icms:icms/100,pis:pis/100,cofins:cofins/100}};
}
export type OperationComparisonInput={
 confirmed:boolean;release2026:string;import2027:Reform2027PreviewInput;
 ipi:string;icms:string;outsideExpenses:string;credits:{icms:string;ipi:string;cbs:string;ibs:string};
 costConfirmed:boolean;targetMargin:string;modality:SalePreviewInput["modality"];
 sale2026:SaleComparison2026Input;supply2027:string;rateOutput:SaleRateOutputInput;outputConfirmed:boolean;
};
export function emptyOperationComparison(source:ComparisonSource):OperationComparisonInput{
 return {confirmed:false,release2026:"",import2027:{registrationDate:"",releaseDate:"",ncm:source.ncm,classificationConfirmed:false,amounts:emptyReform2027Amounts()},ipi:"",icms:"",outsideExpenses:"",credits:{icms:"",ipi:"",cbs:"",ibs:""},costConfirmed:false,targetMargin:"",modality:"",sale2026:emptySaleComparison2026(),supply2027:"",rateOutput:emptySaleRateOutput(),outputConfirmed:false};
}
const fail=(...issues:string[])=>({status:"requires_input" as const,official:false as const,issues});
export function calculateOperationComparison(source:ComparisonSource,input:OperationComparisonInput){
 if(!source||!input||input.confirmed!==true)return fail("Confirme que os cenários representam o mesmo lote, revenda ordinária e créditos de 2026 revisados.");
 if(!date(input.release2026,"2026")||input.release2026<source.registrationDate||!date(input.sale2026?.referenceDate,"2026")||input.sale2026.referenceDate<input.release2026)return fail("Informe liberação e venda em 2026, em ordem cronológica após o registro.");
 if(input.import2027?.ncm!==source.ncm)return fail("Os dois cenários devem ter a mesma NCM.");
 const imp=calculateReform2027ImportPreview(input.import2027);
 if(imp.status!=="preview")return fail(...imp.issues);
 if(input.costConfirmed!==true)return fail("Confirme os valores de importação de 2027 e a recuperabilidade dos créditos.");
 const ipi=cents(input.ipi),icms=cents(input.icms),outside=cents(input.outsideExpenses),base=rounded(imp.baseBrl),cbs=rounded(imp.cbsBrl),ibs=rounded(imp.ibsBrl);
 if(ipi===null||icms===null||outside===null||base===null||cbs===null||ibs===null)return fail("Informe IPI, ICMS e despesas fora da base de 2027, inclusive zero se validado.");
 const ci=cents(input.credits?.icms),cp=cents(input.credits?.ipi),cc=cents(input.credits?.cbs),cb=cents(input.credits?.ibs);
 if(ci===null||cp===null||cc===null||cb===null||ci>icms||cp>ipi||cc>cbs||cb>ibs)return fail("Informe cada crédito válido, limitado ao respectivo tributo da importação de 2027.");
 const gross=base+ipi+icms+cbs+ibs+outside,credit=ci+cp+cc+cb;
 if(gross>MAX||credit>=gross)return fail("Custo ou créditos de 2027 fora dos limites aceitos.");
 const base26=prepareSale2027CommercialBase({grossCost:source.grossBrl.toFixed(2),credits:{icms:source.credits.icms.toFixed(2),ipi:source.credits.ipi.toFixed(2),legacyPisCofins:(source.credits.pis+source.credits.cofins).toFixed(2),cbs:"0",ibs:"0"},costConfirmed:true,pricingMode:"target_margin",manualBase:"",targetMargin:input.targetMargin});
 if(base26.status!=="commercial_base")return fail(...base26.issues);
 const sale26=calculateSale2026AtBase(input.sale2026,base26.baseBrl);
 if(sale26.status!=="comparison")return fail(...sale26.issues);
 const sale27=calculateSale2027Preview({releaseDate:imp.releaseDate,supplyDate:input.supply2027,ncm:source.ncm,modality:input.modality,scopeConfirmed:input.confirmed,grossCost:brl(gross),credits:{icms:brl(ci),ipi:brl(cp),cbs:brl(cc),ibs:brl(cb),legacyPisCofins:"0"},costConfirmed:true,pricingMode:"target_margin",manualBase:"",targetMargin:input.targetMargin,icmsOutput:"",ipiOutput:"",outputMode:"rates",rateOutput:input.rateOutput,outputConfirmed:input.outputConfirmed});
 if(sale27.status!=="preview")return fail(...sale27.issues);
 const delta=(a:number,b:number)=>(Math.round(b*100)-Math.round(a*100))/100;
 return {status:"preview" as const,official:false as const,source,import2027:imp,cost2027:{grossBrl:gross/100,netBrl:(gross-credit)/100,creditsBrl:credit/100,ipiBrl:ipi/100,icmsBrl:icms/100,outsideBrl:outside/100},sale2026:sale26,sale2027:sale27,delta:{grossBrl:delta(source.grossBrl,gross/100),netBrl:delta(source.netBrl,(gross-credit)/100),priceBrl:delta(sale26.commercialTotalBrl,sale27.commercialTotalBrl),pricePercent:delta(sale26.commercialTotalBrl,sale27.commercialTotalBrl)/sale26.commercialTotalBrl*100}};
}

// Shared display rows: the standalone report and the on-screen comparison use
// exactly the same monetary values. Unit figures are computed on the same lot.
export type OperationComparisonPreview=Extract<ReturnType<typeof calculateOperationComparison>,{status:"preview"}>;
export function operationComparisonRows(r:OperationComparisonPreview){
 const s=r.source;
 return [
  ["Desembolso bruto da importação",s.grossBrl,r.cost2027.grossBrl],
  ["Créditos recuperáveis da importação",s.creditBrl,r.cost2027.creditsBrl],
  ["Custo econômico líquido",s.netBrl,r.cost2027.netBrl],
  ["Custo líquido por unidade",s.netBrl/s.quantity,r.cost2027.netBrl/s.quantity],
  ["Base comercial sem tributos da venda",r.sale2026.baseBrl,r.sale2027.baseBrl],
  ["ICMS da venda",r.sale2026.icmsBrl,r.sale2027.icmsOutputBrl],
  ["IPI da venda",r.sale2026.ipiBrl,r.sale2027.ipiOutputBrl],
  ["PIS da venda",r.sale2026.pisBrl,0],
  ["Cofins da venda",r.sale2026.cofinsBrl,0],
  ["CBS da venda",0,r.sale2027.cbsBrl],
  ["IBS da venda",0,r.sale2027.ibsBrl],
  ["Total estimado da venda",r.sale2026.commercialTotalBrl,r.sale2027.commercialTotalBrl],
  ["Preço estimado por unidade",r.sale2026.commercialTotalBrl/s.quantity,r.sale2027.commercialTotalBrl/s.quantity],
 ] as const;
}
