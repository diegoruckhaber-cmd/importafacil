import {REFORM_2027_RATES,REFORM_2027_SOURCES} from "./reform-2027-import-preview.ts";

/** Stage 113: commercial arithmetic for a single lot; not a tax determination or invoice. */
export const SALE_2027_SOURCES = {...REFORM_2027_SOURCES,pgfn:"https://www.gov.br/pgfn/pt-br/cidadania-tributaria/por-tipo-de-ato/pareceres-pgfn-cat-1/pareceres-pgfn-2026"} as const;
export const SALE_CREDIT_FIELDS=[
  {key:"icms",label:"Crédito de ICMS (R$)"},
  {key:"ipi",label:"Crédito de IPI (R$)"},
  {key:"cbs",label:"Crédito de CBS (R$)"},
  {key:"ibs",label:"Crédito de IBS (R$)"},
  {key:"legacyPisCofins",label:"Créditos anteriores PIS/Cofins atribuíveis ao lote (R$)"},
] as const;
export type SaleCreditKey=typeof SALE_CREDIT_FIELDS[number]["key"];
export const emptySaleCredits=()=>Object.fromEntries(SALE_CREDIT_FIELDS.map(f=>[f.key,""])) as Record<SaleCreditKey,string>;
export type SaleCommercialInput={grossCost:string;credits:Record<SaleCreditKey,string>;costConfirmed:boolean;pricingMode:"manual"|"target_margin";manualBase:string;targetMargin:string};
export type SalePreviewInput=SaleCommercialInput&{releaseDate:string;supplyDate:string;ncm:string;modality:""|"own_resale"|"encomenda_resale"|"other";scopeConfirmed:boolean;icmsOutput:string;ipiOutput:string;outputConfirmed:boolean};
type Failure={status:"requires_input"|"manual_review";official:false;issues:string[]};
type Commercial={status:"commercial_base";official:false;grossCostBrl:number;creditsBrl:number;netCostBrl:number;baseBrl:number;commercialDifferenceBrl:number;commercialMarginPercent:number};
export type SalePreviewResult=Failure|{status:"preview";official:false;grossCostBrl:number;creditsBrl:number;netCostBrl:number;baseBrl:number;commercialDifferenceBrl:number;commercialMarginPercent:number;icmsOutputBrl:number;ipiOutputBrl:number;cbsBrl:number;ibsStateBrl:number;ibsMunicipalBrl:number;ibsBrl:number;commercialTotalBrl:number;rates:typeof REFORM_2027_RATES};
const fail=(status:Failure["status"],...issues:string[]):Failure=>({status,official:false,issues});
const MAX_CENTS=1_000_000_000_000;
function cents(raw:unknown):number|null {
  if(typeof raw!=="string"||!/^\d{1,11}(?:[,.]\d{1,2})?$/.test(raw.trim()))return null;
  const [whole,fraction=""]=raw.trim().split(/[,.]/);
  const value=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(value)&&value<=MAX_CENTS?value:null;
}
function validDate(raw:unknown):raw is string {
  return typeof raw==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(raw)&&Number.isFinite(new Date(raw+"T00:00:00Z").valueOf())&&new Date(raw+"T00:00:00Z").toISOString().slice(0,10)===raw;
}
export function prepareSale2027CommercialBase(input:SaleCommercialInput):Commercial|Failure {
  if(!input||input.costConfirmed!==true)return fail("requires_input","Confirme o custo bruto e a atribuição dos créditos recuperáveis, sem dupla contagem.");
  const gross=cents(input.grossCost);
  if(gross===null||gross===0)return fail("requires_input","Informe o custo bruto positivo em reais.");
  let credit=0;
  for(const field of SALE_CREDIT_FIELDS){
    const amount=cents(input.credits?.[field.key]);
    if(amount===null)return fail("requires_input",field.label+": informe valor válido; zero apenas se confirmado.");
    credit+=amount;
  }
  if(input.credits&&Object.keys(input.credits).some(k=>!SALE_CREDIT_FIELDS.some(f=>f.key===k)))return fail("requires_input","Há créditos não previstos no escopo.");
  if(credit>=gross)return fail("requires_input","Os créditos devem ser inferiores ao custo bruto do lote.");
  const net=gross-credit;
  let base:number|null;
  if(input.pricingMode==="manual")base=cents(input.manualBase);
  else if(input.pricingMode==="target_margin"){
    const margin=cents(input.targetMargin);
    if(margin===null||margin>=10000)return fail("requires_input","Informe margem alvo entre 0 e menos de 100%, com até duas casas.");
    const denominator=BigInt(10000-margin);
    base=Number((BigInt(net)*BigInt(10000)+denominator-BigInt(1))/denominator);
  } else return fail("requires_input","Selecione a forma de definir a base.");
  if(base===null||base<=0||base>MAX_CENTS)return fail("requires_input","A base comercial deve ser positiva e limitada a R$ 10 bilhões.");
  return {status:"commercial_base",official:false,grossCostBrl:gross/100,creditsBrl:credit/100,netCostBrl:net/100,baseBrl:base/100,commercialDifferenceBrl:(base-net)/100,commercialMarginPercent:(base-net)/base*100};
}
export function calculateSale2027Preview(input:SalePreviewInput):SalePreviewResult {
  if(!input||!validDate(input.releaseDate)||!validDate(input.supplyDate))return fail("requires_input","Informe datas válidas de liberação e fornecimento efetivo.");
  if(input.supplyDate<"2027-01-01"||input.supplyDate>"2027-12-31"||input.releaseDate<"2026-01-01"||input.releaseDate>"2027-12-31")return fail("manual_review","Esta prévia contempla fornecimento em 2027 após liberação em 2026 ou 2027.");
  if(input.supplyDate<input.releaseDate)return fail("manual_review","O fornecimento não pode anteceder a liberação nesta prévia.");
  if(input.modality!=="own_resale"&&input.modality!=="encomenda_resale")return fail(input.modality===""?"requires_input":"manual_review","Selecione revenda própria ordinária ou venda própria em importação por encomenda. Outras operações exigem análise separada.");
  if(typeof input.ncm!=="string"||!/^\d{8}$/.test(input.ncm))return fail("requires_input","Informe uma NCM de oito dígitos.");
  if(input.scopeConfirmed!==true)return fail("requires_input","Confirme a tributação integral CBS/IBS e o escopo da venda ordinária.");
  const prepared=prepareSale2027CommercialBase(input);
  if(prepared.status!=="commercial_base")return prepared;
  if(input.outputConfirmed!==true)return fail("requires_input","Confirme a composição da base do art. 12 e os valores de saída de ICMS/IPI validados para este preço.");
  const icms=cents(input.icmsOutput),ipi=cents(input.ipiOutput);
  if(icms===null||ipi===null)return fail("requires_input","Informe os montantes de ICMS e IPI da venda, inclusive zero se não incidente.");
  const base=Math.round(prepared.baseBrl*100);
  const cbs=Math.floor((base*104+500)/1000);
  const state=Math.floor((base+1000)/2000),municipal=Math.floor((base+1000)/2000);
  const total=base+icms+ipi+cbs+state+municipal;
  return {status:"preview",official:false,grossCostBrl:prepared.grossCostBrl,creditsBrl:prepared.creditsBrl,netCostBrl:prepared.netCostBrl,baseBrl:prepared.baseBrl,commercialDifferenceBrl:prepared.commercialDifferenceBrl,commercialMarginPercent:prepared.commercialMarginPercent,icmsOutputBrl:icms/100,ipiOutputBrl:ipi/100,cbsBrl:cbs/100,ibsStateBrl:state/100,ibsMunicipalBrl:municipal/100,ibsBrl:(state+municipal)/100,commercialTotalBrl:total/100,rates:REFORM_2027_RATES};
}
