import {REFORM_2027_RATES,REFORM_2027_SOURCES} from "./reform-2027-import-preview.ts";

/** Stages 113/115: commercial arithmetic for a single lot; not a tax determination or invoice. */
export const SALE_2027_SOURCES = {...REFORM_2027_SOURCES,pgfn:"https://www.gov.br/pgfn/pt-br/cidadania-tributaria/por-tipo-de-ato/pareceres-pgfn-cat-1/pareceres-pgfn-2026",icms:"https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp87.htm",ipi:"https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2010/decreto/d7212.htm",spConsult:"https://legislacao.fazenda.sp.gov.br/Paginas/RC32505_2025.aspx",pisCofins:"https://www.gov.br/pgfn/pt-br/cidadania-tributaria/por-assunto/pis-cofins-2/icms-e-tributos-na-base-de-calculo-pis-cofins-1",grossRevenue:"https://www.planalto.gov.br/ccivil_03/decreto-lei/del1598compilado.htm",testYear:"https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2025/dezembro/comunicado-conjunto"} as const;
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
export type SaleRateOutputInput={sourceUf:string;destinationUf:string;icmsRate:string;ipiRate:string;icmsConsumptionTreatment:""|"include"|"exclude";legalReference:string;ordinaryB2BConfirmed:boolean};
export const emptySaleRateOutput=():SaleRateOutputInput=>({sourceUf:"",destinationUf:"",icmsRate:"",ipiRate:"",icmsConsumptionTreatment:"",legalReference:"",ordinaryB2BConfirmed:false});
export const SALE_UFS=["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"] as const;
export type SaleComparison2026Input={referenceDate:string;icmsRate:string;ipiRate:string;pisRate:string;cofinsRate:string;confirmed:boolean};
export const emptySaleComparison2026=():SaleComparison2026Input=>({referenceDate:"",icmsRate:"",ipiRate:"",pisRate:"",cofinsRate:"",confirmed:false});
export type SalePreviewInput=SaleCommercialInput&{releaseDate:string;supplyDate:string;ncm:string;modality:""|"own_resale"|"encomenda_resale"|"other";scopeConfirmed:boolean;icmsOutput:string;ipiOutput:string;outputConfirmed:boolean;outputMode?:"amounts"|"rates";rateOutput?:SaleRateOutputInput};
type Failure={status:"requires_input"|"manual_review";official:false;issues:string[]};
type Commercial={status:"commercial_base";official:false;grossCostBrl:number;creditsBrl:number;netCostBrl:number;baseBrl:number;commercialDifferenceBrl:number;commercialMarginPercent:number};
export type SalePreviewResult=Failure|{status:"preview";official:false;grossCostBrl:number;creditsBrl:number;netCostBrl:number;baseBrl:number;commercialDifferenceBrl:number;commercialMarginPercent:number;icmsOutputBrl:number;ipiOutputBrl:number;cbsBrl:number;ibsStateBrl:number;ibsMunicipalBrl:number;ibsBrl:number;commercialTotalBrl:number;merchandisePriceBrl:number;saleTaxesBrl:number;outputMode:"amounts"|"rates";icmsBaseBrl:number|null;ipiBaseBrl:number|null;icmsRatePercent:number|null;ipiRatePercent:number|null;icmsConsumptionTreatment:"include"|"exclude"|null;legalReference:string|null;rates:typeof REFORM_2027_RATES};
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
// Exact half-up cent rounding. Rates are hundredths of a percentage point.
function roundRatio(numerator:bigint,denominator:bigint):number {
  return Number((numerator*BigInt(2)+denominator)/(BigInt(2)*denominator));
}
function rateAmount(base:number,rate:number):number {
  return roundRatio(BigInt(base)*BigInt(rate),BigInt(10000));
}
// Gross-up with the amount of the tax already inside its own base.
function grossUp(net:number,rate:number):number {
  return roundRatio(BigInt(net)*BigInt(10000),BigInt(10000-rate));
}
function validRate(raw:unknown,maximum:number,inclusive=false):number|null {
  const rate=cents(raw);return rate!==null&&(inclusive?rate<=maximum:rate<maximum)?rate:null;
}
function validMoney(value:number):boolean{return Number.isSafeInteger(value)&&value>=0&&value<=MAX_CENTS;}
type OutputAmounts={icms:number;ipi:number;icmsBase:number|null;ipiBase:number|null;icmsRate:number|null;ipiRate:number|null;treatment:"include"|"exclude"|null;reference:string|null};
function calculateOutputAmounts(input:SalePreviewInput,base:number,cbsIbs:number):OutputAmounts|Failure {
  if(input.outputMode===undefined||input.outputMode==="amounts"){
    const icms=cents(input.icmsOutput),ipi=cents(input.ipiOutput);
    if(icms===null||ipi===null)return fail("requires_input","Informe os montantes de ICMS e IPI da venda, inclusive zero se não incidente.");
    return {icms,ipi,icmsBase:null,ipiBase:null,icmsRate:null,ipiRate:null,treatment:null,reference:null};
  }
  if(input.outputMode!=="rates")return fail("requires_input","Selecione um modo válido de apuração de ICMS/IPI.");
  const assumptions=input.rateOutput;
  if(!assumptions||assumptions.ordinaryB2BConfirmed!==true)return fail("requires_input","Confirme a operação B2B ordinária entre contribuintes para revenda/industrialização, com IPI excluído da base de ICMS e sem benefícios específicos na saída.");
  if(!SALE_UFS.some(uf=>uf===assumptions.sourceUf)||!SALE_UFS.some(uf=>uf===assumptions.destinationUf))return fail("requires_input","Informe as UFs de origem e destino da venda.");
  if(assumptions.icmsConsumptionTreatment!=="include"&&assumptions.icmsConsumptionTreatment!=="exclude")return fail("requires_input","Confirme expressamente o tratamento de CBS/IBS na base do ICMS da saída; não há tratamento padrão.");
  if(typeof assumptions.legalReference!=="string"||assumptions.legalReference.trim().length<3||assumptions.legalReference.trim().length>300)return fail("requires_input","Identifique a fonte ou orientação fiscal validada para as premissas da saída (3 a 300 caracteres).");
  const icmsRate=validRate(assumptions.icmsRate,10000),ipiRate=validRate(assumptions.ipiRate,10000,true);
  if(icmsRate===null||ipiRate===null)return fail("requires_input","Informe ICMS de 0 a menos de 100% e IPI de 0 a 100%, com até duas casas. Zero somente quando validado; outras alíquotas exigem cálculo manual.");
  const initialIcmsBase=base+(assumptions.icmsConsumptionTreatment==="include"?cbsIbs:0);
  const icmsBase=grossUp(initialIcmsBase,icmsRate);
  const icms=icmsBase-initialIcmsBase;
  const ipiBase=base+icms; // ICMS no preço da mercadoria; CBS/IBS e IPI próprios fora.
  const ipi=rateAmount(ipiBase,ipiRate);
  if(![icmsBase,icms,ipiBase,ipi].every(validMoney))return fail("requires_input","A base ou o tributo calculado ultrapassa o limite de R$ 10 bilhões; use análise específica.");
  return {icms,ipi,icmsBase,ipiBase,icmsRate,ipiRate,treatment:assumptions.icmsConsumptionTreatment,reference:assumptions.legalReference.trim()};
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
  const base=Math.round(prepared.baseBrl*100);
  const cbs=Math.floor((base*104+500)/1000);
  const state=Math.floor((base+1000)/2000),municipal=Math.floor((base+1000)/2000);
  const output=calculateOutputAmounts(input,base,cbs+state+municipal);
  if("status" in output)return output;
  const {icms,ipi}=output;
  const saleTaxes=icms+ipi+cbs+state+municipal,total=base+saleTaxes;
  if(![saleTaxes,total].every(validMoney))return fail("requires_input","O total da venda ultrapassa o limite de R$ 10 bilhões; use análise específica.");
  return {status:"preview",official:false,grossCostBrl:prepared.grossCostBrl,creditsBrl:prepared.creditsBrl,netCostBrl:prepared.netCostBrl,baseBrl:prepared.baseBrl,commercialDifferenceBrl:prepared.commercialDifferenceBrl,commercialMarginPercent:prepared.commercialMarginPercent,icmsOutputBrl:icms/100,ipiOutputBrl:ipi/100,cbsBrl:cbs/100,ibsStateBrl:state/100,ibsMunicipalBrl:municipal/100,ibsBrl:(state+municipal)/100,commercialTotalBrl:total/100,merchandisePriceBrl:(base+icms)/100,saleTaxesBrl:saleTaxes/100,outputMode:input.outputMode==="rates"?"rates":"amounts",icmsBaseBrl:output.icmsBase===null?null:output.icmsBase/100,ipiBaseBrl:output.ipiBase===null?null:output.ipiBase/100,icmsRatePercent:output.icmsRate===null?null:output.icmsRate/100,ipiRatePercent:output.ipiRate===null?null:output.ipiRate/100,icmsConsumptionTreatment:output.treatment,legalReference:output.reference,rates:REFORM_2027_RATES};
}


// Isolated counterfactual: same net commercial base/margin, not a recalculation of 2026 import cost.
export type Sale2026AtBaseResult=Failure|{status:"comparison";official:false;referenceDate:string;baseBrl:number;pisCofinsBaseBrl:number;icmsBaseBrl:number;ipiBaseBrl:number;pisBrl:number;cofinsBrl:number;icmsBrl:number;ipiBrl:number;merchandisePriceBrl:number;saleTaxesBrl:number;commercialTotalBrl:number;rates:{pis:number;cofins:number;icms:number;ipi:number}};
export function calculateSale2026AtBase(input:SaleComparison2026Input,baseBrl:number):Sale2026AtBaseResult {
  if(!input||input.confirmed!==true)return fail("requires_input","Confirme o cenário hipotético 2026: mesmas premissas econômicas, venda B2B ordinária, alíquotas validadas, dispensa de recolhimento IBS/CBS do art. 348 e exclusão de ICMS/IPI das contribuições.");
  if(!validDate(input.referenceDate)||input.referenceDate<"2026-01-01"||input.referenceDate>"2026-12-31")return fail("requires_input","Informe uma data de referência válida de 2026.");
  const icmsRate=validRate(input.icmsRate,10000),ipiRate=validRate(input.ipiRate,10000,true),pisRate=validRate(input.pisRate,5000),cofinsRate=validRate(input.cofinsRate,5000);
  if(icmsRate===null||ipiRate===null||pisRate===null||cofinsRate===null||pisRate+cofinsRate>=5000)return fail("requires_input","Informe as quatro alíquotas confirmadas. ICMS <100%, IPI até 100%, PIS+Cofins <50%; outras situações exigem análise específica.");
  const base=Math.round(baseBrl*100);
  if(!validMoney(base)||base===0)return fail("requires_input","Base comercial inválida.");
  // PIS and Cofins inside the price, but ICMS destaque and IPI fora excluded from their base.
  // Find the nearest exact cent reconciliation, accounting for rounding each contribution individually.
  const candidate=grossUp(base,pisRate+cofinsRate);
  let contributionBase:number|null=null;
  for(const offset of [0,-1,1,-2,2,-3,3]){
    const v=candidate+offset;
    if(v>=base&&v-rateAmount(v,pisRate)-rateAmount(v,cofinsRate)===base){contributionBase=v;break;}
  }
  if(contributionBase===null)return fail("manual_review","Não foi possível reconciliar as contribuições ao centavo; valide manualmente.");
  const pis=rateAmount(contributionBase,pisRate),cofins=rateAmount(contributionBase,cofinsRate);
  const merchandise=grossUp(contributionBase,icmsRate),icms=merchandise-contributionBase,ipi=rateAmount(merchandise,ipiRate);
  const total=merchandise+ipi,taxes=pis+cofins+icms+ipi;
  if(![contributionBase,merchandise,icms,ipi,total,taxes].every(validMoney))return fail("requires_input","O cenário ultrapassa o limite de R$ 10 bilhões; use análise específica.");
  return {status:"comparison",official:false,referenceDate:input.referenceDate,baseBrl:base/100,pisCofinsBaseBrl:contributionBase/100,icmsBaseBrl:merchandise/100,ipiBaseBrl:merchandise/100,pisBrl:pis/100,cofinsBrl:cofins/100,icmsBrl:icms/100,ipiBrl:ipi/100,merchandisePriceBrl:merchandise/100,saleTaxesBrl:taxes/100,commercialTotalBrl:total/100,rates:{pis:pisRate/100,cofins:cofinsRate/100,icms:icmsRate/100,ipi:ipiRate/100}};
}

export type SaleComparison2026Result=Failure|(Extract<Sale2026AtBaseResult,{status:"comparison"}>&{deltaTotalBrl:number;deltaPercent:number});
export function calculateSale2026Comparison(input:SaleComparison2026Input,sale:SalePreviewResult):SaleComparison2026Result {
  if(sale?.status!=="preview"||sale.official!==false)return fail("requires_input","Calcule a prévia 2027 antes de comparar.");
  const result=calculateSale2026AtBase(input,sale.baseBrl);
  if(result.status!=="comparison")return result;
  const delta=Math.round(sale.commercialTotalBrl*100)-Math.round(result.commercialTotalBrl*100);
  return {...result,deltaTotalBrl:delta/100,deltaPercent:delta/(result.commercialTotalBrl*100)*100};
}
