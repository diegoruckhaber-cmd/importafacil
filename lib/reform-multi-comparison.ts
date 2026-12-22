/** Stage 118. Read-only V2 snapshot, cent-conciled per item; independent 2027 preview. */
import {calculateOperationComparison,emptyOperationComparison,type ComparisonSource,type OperationComparisonInput,type OperationComparisonPreview} from "./reform-operation-comparison.ts";
import {SALE_UFS} from "./reform-2027-sale-preview.ts";
export const MAX_COMPARISON_ITEMS=20;
const LIMIT=1_000_000_000_000;
const toCents=(n:number)=>Math.round(n*100);
const sum=(a:number[])=>a.reduce((s,n)=>s+n,0);
const valid=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=LIMIT/100;
const ack=(actual:number,reported:unknown)=>valid(reported)&&Math.abs(actual-reported)<=.011;
export function comparisonMoneyCents(s:unknown):number|null{
 if(typeof s!=="string"||!/^\d{1,11}(?:[,.]\d{1,2})?$/.test(s.trim()))return null;
 const [a,b=""]=s.trim().split(/[,.]/);const n=Number(a)*100+Number(b.padEnd(2,"0"));
 return Number.isSafeInteger(n)&&n<=LIMIT?n:null;
}
// Floor/ceil allocation from existing precise values. No unexplained economic
// amount is moved between items. Each allocated cell differs by < 1 cent.
function reconcile(values:number[],target:number,caps?:number[],mins?:number[]):number[]|null{
 const scaled=values.map(v=>v*100);
 const base=scaled.map((v,i)=>Math.max(Math.floor(v+1e-7),mins?.[i]??0));
 const upper=scaled.map((v,i)=>Math.min(Math.ceil(v-1e-7),caps?.[i]??LIMIT));
 if(base.some((v,i)=>v>upper[i]))return null;
 let remaining=target-sum(base);
 if(remaining<0||remaining>sum(upper.map((v,i)=>v-base[i])))return null;
 const order=scaled.map((v,i)=>({i,f:v-base[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
 for(const {i} of order){if(remaining&&base[i]<upper[i]){base[i]++;remaining--;}}
 return remaining===0?base:null;
}
export type MultiComparisonSource={items:Array<{id:string;source:ComparisonSource}>;grossBrl:number;creditBrl:number;netBrl:number;reportedNetBrl:number};
export function deriveMultiComparisonSource(raw:unknown,drafts:unknown):MultiComparisonSource|null{
 if(!raw||typeof raw!=="object"||!Array.isArray(drafts))return null;
 const v=raw as Record<string,any>,o=v.operation,s=v.summary,c=v.completion,rows=v.items;
 if(v.contract!=="importafacil-simulation-v2"||!["calculated","alert"].includes(v.status)||!Array.isArray(rows)||rows.length<2||rows.length>MAX_COMPARISON_ITEMS||drafts.length!==rows.length||!c||c.totalItems!==rows.length||c.completedItems!==rows.length||c.pendingItems!==0||c.consolidatedAvailable!==true||!Array.isArray(v.issues)||v.issues.some((i:any)=>!i||["blocking","validation"].includes(i.level))||!s||s.economicCostStatus!=="calculated"||!o||typeof o.date!=="string"||!/^2026-\d{2}-\d{2}$/.test(o.date)||!Number.isFinite(Date.parse(o.date+"T00:00:00Z"))||new Date(o.date+"T00:00:00Z").toISOString().slice(0,10)!==o.date||!["lucro-real","lucro-presumido"].includes(o.companyTaxRegime)||!SALE_UFS.some(uf=>uf===o.destinationUf))return null;
 const ids=new Set<string>();
 const taxKeys=["ii","ipi","icms","pisImport","cofinsImport"] as const;
 const taxSummary=["iiBrl","ipiBrl","icmsImportBrl","pisImportBrl","cofinsImportBrl"];
 const creditKeys=["icmsCredit","ipiCredit","pisImportCredit","cofinsImportCredit"] as const;
 const creditSummary=["icmsCreditBrl","ipiCreditBrl","pisImportCreditBrl","cofinsImportCreditBrl"];
 const taxMap=[2,1,3,4];
 const rawItems: Array<{id:string;row:any;gross:number;net:number;tax:number[];credits:number[]}>= [];
 for(const row of rows){
  const id=row?.itemId, calc=row?.calculation, cr=row?.creditAnalysis;
  const matches=drafts.filter(d=>d?.id===id);
  if(typeof id!=="string"||!id||ids.has(id)||matches.length!==1||matches[0]?.destination!=="commercial_resale"||!["calculated","alert"].includes(row.status)||!/^\d{8}$/.test(row.ncm)||typeof row.ncm!=="string"||typeof row.origin!=="string"||typeof row.quantity!=="number"||!Number.isFinite(row.quantity)||row.quantity<=0||!calc||!cr)return null;
  ids.add(id);
  const gross=calc.landedCostIncludingDefense,net=row.commercial?.economicNetCostBrl;
  const tax=taxKeys.map(k=>calc.taxLines?.[k]?.payable??calc.taxLines?.[k]?.value),credits=creditKeys.map(k=>cr[k]);
  if(!valid(gross)||gross<=0||!valid(net)||net<=0||!tax.every(valid)||!credits.every(valid)||!ack(sum(credits),cr.totalRecoverableCredits)||!ack(gross-sum(credits),net)||credits.some((n,i)=>n-tax[taxMap[i]]>1e-7))return null;
  rawItems.push({id,row,gross,net,tax,credits});
 }
 const grossRaw=sum(rawItems.map(x=>x.gross)),creditRaw=sum(rawItems.map(x=>sum(x.credits))),netRaw=sum(rawItems.map(x=>x.net));
 if(!ack(grossRaw,s.grossDisbursementBrl)||!ack(creditRaw,s.recoverableTaxCreditsBrl)||!ack(netRaw,s.economicNetCostBrl))return null;
 const gross=reconcile(rawItems.map(x=>x.gross),toCents(s.grossDisbursementBrl));
 if(!gross)return null;
 const taxRaw=taxSummary.map((k,j)=>{const val=sum(rawItems.map(x=>x.tax[j]));return ack(val,s[k])?val:NaN;});
 const categoryRaw=creditSummary.map((k,j)=>{const val=sum(rawItems.map(x=>x.credits[j]));return ack(val,s[k])?val:NaN;});
 if(!categoryRaw.every(valid)||!taxRaw.every(valid))return null;
 const creditGrand=toCents(s.recoverableTaxCreditsBrl);
 const category=reconcile(categoryRaw,creditGrand);
 if(!category)return null;
 const credits=category.map((target,j)=>reconcile(rawItems.map(x=>x.credits[j]),target));
 if(credits.some(c=>!c))return null;
 // Preserve each rounded credit within its corresponding tax. Rounding the
 // aggregate credit once may require a tax column cent above its independent
 // rounding; each individual tax remains strictly floor/ceil of the source.
 const taxes=taxRaw.map((val,j)=>{
  const index=taxMap.indexOf(j),mins=index<0?undefined:credits[index]!;
  const amounts=rawItems.map(x=>x.tax[j]);
  const minimum=sum(amounts.map((n,i)=>Math.max(Math.floor(n*100+1e-7),mins?.[i]??0)));
  return reconcile(amounts,Math.max(toCents(val),minimum),undefined,mins);
 });
 if(taxes.some(t=>!t))return null;
 const net=toCents(s.grossDisbursementBrl)-creditGrand,reportedNet=toCents(s.economicNetCostBrl);
 if(Math.abs(net-reportedNet)>1||net<=0)return null;
 const items=rawItems.map((x,i)=>{
  const [ii,ipi,icms,pis,cofins]=taxes.map(t=>t![i]/100);
  const [ci,cp,cpi,cc]=credits.map(c=>c![i]);
  const credit=ci+cp+cpi+cc,itemNet=gross[i]-credit;
  const source:ComparisonSource={name:String(x.row.name??x.id),ncm:x.row.ncm,quantity:x.row.quantity,origin:x.row.origin,uf:o.destinationUf,registrationDate:o.date,regime:o.companyTaxRegime,grossBrl:gross[i]/100,netBrl:itemNet/100,creditBrl:credit/100,credits:{icms:ci/100,ipi:cp/100,pis:cpi/100,cofins:cc/100},taxes:{ii,ipi,icms,pis,cofins}};
  return {id:x.id,source};
 });
 if(items.some(x=>x.source.netBrl<=0))return null;
 return {items,grossBrl:sum(gross)/100,creditBrl:creditGrand/100,netBrl:net/100,reportedNetBrl:reportedNet/100};
}
export type MultiItemInput={id:string;premises:OperationComparisonInput;manualShared:string;confirmed:boolean};
export type MultiComparisonInput={
 release2026:string;saleDate2026:string;registration2027:string;release2027:string;saleDate2027:string;
 modality:OperationComparisonInput["modality"];sourceUf:string;destinationUf:string;
 allocationMode:""|"customs_value"|"manual";sharedOutsideExpenses:string;confirmed:boolean;items:MultiItemInput[];
};
export function emptyMultiComparison(source:MultiComparisonSource):MultiComparisonInput{
 return {release2026:"",saleDate2026:"",registration2027:"",release2027:"",saleDate2027:"",modality:"",sourceUf:"",destinationUf:"",allocationMode:"",sharedOutsideExpenses:"",confirmed:false,items:source.items.map(i=>({id:i.id,premises:emptyOperationComparison(i.source),manualShared:"",confirmed:false}))};
}
const fail=(...issues:string[])=>({status:"requires_input" as const,official:false as const,issues});
export function allocateMultiExpenses(source:MultiComparisonSource,input:MultiComparisonInput){
 if(!source||!input||!Array.isArray(input.items)||input.items.length!==source.items.length||new Set(input.items.map(i=>i.id)).size!==input.items.length||source.items.some((r,i)=>r.id!==input.items[i]?.id))return fail("Os itens e sua ordem devem corresponder ao resultado de 2026.");
 const total=comparisonMoneyCents(input.sharedOutsideExpenses);
 if(total===null)return fail("Informe o total de despesas comuns fora da base, inclusive zero se confirmado.");
 if(input.allocationMode==="manual"){
  const parts=input.items.map(i=>comparisonMoneyCents(i.manualShared));
  if(parts.some(p=>p===null)||sum(parts as number[])!==total)return fail("O rateio manual deve somar exatamente o total de despesas comuns.");
  return {status:"allocated" as const,parts:parts as number[],total};
 }
 if(input.allocationMode!=="customs_value")return fail("Selecione o critério de rateio de despesas comuns.");
 const weights=input.items.map(i=>comparisonMoneyCents(i.premises?.import2027?.amounts?.customsValue));
 if(weights.some(n=>n===null||n<=0))return fail("Informe o valor aduaneiro positivo de todos os produtos para o rateio proporcional.");
 const den=BigInt(sum(weights as number[]));
 const divisions=(weights as number[]).map((w,i)=>{const n=BigInt(total)*BigInt(w);return {i,q:Number(n/den),rem:n%den};});
 const parts=divisions.map(v=>v.q);let remainder=total-sum(parts);
 divisions.sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1);
 for(const {i} of divisions){if(remainder>0){parts[i]++;remainder--;}}
 return {status:"allocated" as const,parts,total};
}
export function calculateMultiOperationComparison(source:MultiComparisonSource,input:MultiComparisonInput){
 if(!source||source.items.length<2||source.items.length>MAX_COMPARISON_ITEMS||input?.confirmed!==true)return fail("Confirme as premissas comuns e o critério de rateio para todos os produtos.");
 if(!SALE_UFS.some(uf=>uf===input.sourceUf)||!SALE_UFS.some(uf=>uf===input.destinationUf))return fail("Informe as UFs de vendedor e comprador.");
 const allocation=allocateMultiExpenses(source,input);
 if(allocation.status!=="allocated")return allocation;
 const items:Array<{id:string;result:OperationComparisonPreview;premises:OperationComparisonInput;sharedBrl:number;directBrl:number}>=[];
 const issues:string[]=[];
 source.items.forEach((item,i)=>{
  const row=input.items[i],p=row.premises,shared=allocation.parts[i],direct=comparisonMoneyCents(p.outsideExpenses);
  if(row.confirmed!==true||direct===null||direct+shared>LIMIT){issues.push("Item "+(i+1)+" ("+item.source.ncm+"): confirme todas as premissas e despesas.");return;}
  const premises:OperationComparisonInput={...p,confirmed:true,release2026:input.release2026,modality:input.modality,import2027:{...p.import2027,ncm:item.source.ncm,registrationDate:input.registration2027,releaseDate:input.release2027,classificationConfirmed:true},outsideExpenses:((direct+shared)/100).toFixed(2),costConfirmed:true,sale2026:{...p.sale2026,referenceDate:input.saleDate2026,confirmed:true},supply2027:input.saleDate2027,rateOutput:{...p.rateOutput,sourceUf:input.sourceUf,destinationUf:input.destinationUf,ordinaryB2BConfirmed:true},outputConfirmed:true};
  const result=calculateOperationComparison(item.source,premises);
  if(result.status!=="preview"){issues.push(...result.issues.map(v=>"Item "+(i+1)+" ("+item.source.ncm+"): "+v));return;}
  items.push({id:item.id,result,premises,sharedBrl:shared/100,directBrl:direct/100});
 });
 if(issues.length)return fail(...issues);
 const total=(get:(r:OperationComparisonPreview)=>number)=>sum(items.map(i=>toCents(get(i.result))))/100;
 const gross26=total(r=>r.source.grossBrl),credit26=total(r=>r.source.creditBrl),net26=total(r=>r.source.netBrl);
 if(toCents(gross26)!==toCents(source.grossBrl)||toCents(credit26)!==toCents(source.creditBrl)||toCents(net26)!==toCents(source.netBrl))return fail("A soma dos itens de 2026 não reconcilia com o resultado de origem.");
 const rows=[
  ["Desembolso bruto",gross26,total(r=>r.cost2027.grossBrl)],
  ["Créditos recuperáveis",credit26,total(r=>r.cost2027.creditsBrl)],
  ["Custo econômico líquido",net26,total(r=>r.cost2027.netBrl)],
  ["Base comercial",total(r=>r.sale2026.baseBrl),total(r=>r.sale2027.baseBrl)],
  ["ICMS da venda",total(r=>r.sale2026.icmsBrl),total(r=>r.sale2027.icmsOutputBrl)],
  ["IPI da venda",total(r=>r.sale2026.ipiBrl),total(r=>r.sale2027.ipiOutputBrl)],
  ["PIS da venda",total(r=>r.sale2026.pisBrl),0],
  ["Cofins da venda",total(r=>r.sale2026.cofinsBrl),0],
  ["CBS da venda",0,total(r=>r.sale2027.cbsBrl)],
  ["IBS da venda",0,total(r=>r.sale2027.ibsBrl)],
  ["Total estimado da venda",total(r=>r.sale2026.commercialTotalBrl),total(r=>r.sale2027.commercialTotalBrl)],
 ] as const;
 if(rows.some(([,a,b])=>!valid(a)||!valid(b)))return fail("O valor consolidado excede o limite da prévia.");
 const delta=(a:number,b:number)=>(toCents(b)-toCents(a))/100;
 return {status:"preview" as const,official:false as const,source,items,rows,sharedBrl:allocation.total/100,allocationMode:input.allocationMode,delta:{grossBrl:delta(rows[0][1],rows[0][2]),netBrl:delta(rows[2][1],rows[2][2]),saleBrl:delta(rows[10][1],rows[10][2]),salePercent:delta(rows[10][1],rows[10][2])/rows[10][1]*100}};
}
export type MultiComparisonPreview=Extract<ReturnType<typeof calculateMultiOperationComparison>,{status:"preview"}>;
