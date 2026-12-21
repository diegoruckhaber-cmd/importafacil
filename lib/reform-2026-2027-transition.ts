/** Stage 112 — independent, non-official diagnostic. No integration with official costs. */
export const TRANSITION_SOURCES = {
  lc214: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm",
  law10865: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865.htm",
  decree: "https://legis.senado.gov.br/norma/43106091/publicacao/43105497",
} as const;

function validDate(raw: unknown): raw is string {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const parsed = new Date(raw + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10) === raw;
}
const inWindow = (date:string) => date >= "2026-01-01" && date <= "2027-12-31";
function cents(raw:unknown):number|null {
  if(typeof raw !== "string" || !/^\d{1,11}(?:[,.]\d{1,2})?$/.test(raw.trim())) return null;
  const [whole, decimal=""] = raw.trim().split(/[,.]/);
  const value=Number(whole)*100+Number(decimal.padEnd(2,"0"));
  return Number.isSafeInteger(value) && value<=1_000_000_000_000 ? value : null;
}
type Pending = {status:"requires_input"|"manual_review"; official:false; issues:string[]};
const pending=(status:Pending["status"], ...issues:string[]):Pending=>({status,official:false,issues});

export type TransitionDatesInput = {
  registrationDate:string; releaseDate:string; ordinaryImportConfirmed:boolean;
  saleMode:"none"|"regular_confirmed"|"manual_review"; supplyDate:string; invoiceDate:string;
};
export type TransitionDatesResult = Pending | {
  status:"diagnostic"; official:false;
  importStage:"legacy_2026"|"cross_year_nonduplication"|"new_2027";
  saleStage:"not_assessed"|"legacy_supply"|"new_supply"|"manual_review";
};
export function assessTransitionDates(input:TransitionDatesInput):TransitionDatesResult {
  if(!input || !validDate(input.registrationDate) || !validDate(input.releaseDate))
    return pending("requires_input","Informe datas válidas de registro e liberação.");
  if(!inWindow(input.registrationDate)||!inWindow(input.releaseDate))
    return pending("manual_review","A análise abrange apenas 2026 e 2027.");
  if(input.releaseDate<input.registrationDate)
    return pending("requires_input","A liberação não pode anteceder o registro.");
  if(input.ordinaryImportConfirmed!==true)
    return pending("requires_input","Confirme que é a mesma importação definitiva ordinária, com fatos geradores nas datas indicadas e sem exceções legais.");
  let saleStage:Extract<TransitionDatesResult,{status:"diagnostic"}>["saleStage"]="not_assessed";
  if(input.saleMode==="regular_confirmed") {
    if(!validDate(input.supplyDate)||!validDate(input.invoiceDate))
      return pending("requires_input","Informe a data do fornecimento efetivo e a data da nota fiscal.");
    if(!inWindow(input.supplyDate)||!inWindow(input.invoiceDate))
      return pending("manual_review","As datas da venda também devem estar em 2026 ou 2027.");
    if(input.supplyDate<input.releaseDate || input.invoiceDate<input.releaseDate || input.invoiceDate<input.supplyDate)
      saleStage="manual_review";
    else saleStage=input.supplyDate<"2027-01-01"?"legacy_supply":"new_supply";
  } else if(input.saleMode==="manual_review") saleStage="manual_review";
  else if(input.saleMode!=="none") return pending("requires_input","Selecione a situação do faturamento.");
  return {status:"diagnostic",official:false,importStage:input.registrationDate>="2027-01-01"?"new_2027":input.releaseDate>="2027-01-01"?"cross_year_nonduplication":"legacy_2026",saleStage};
}

export type LegacyCreditsInput = {pisBalance:string; cofinsBalance:string; confirmed:boolean};
export type LegacyCreditsResult = Pending|{status:"preview";official:false;balanceBrl:number};
export function assessLegacyCredits(input:LegacyCreditsInput):LegacyCreditsResult {
  if(!input || input.confirmed!==true)
    return pending("requires_input","Confirme a validade, escrituração e saldo remanescente dos créditos legais, sem duplicidade.");
  const pis=cents(input.pisBalance),cofins=cents(input.cofinsBalance);
  if(pis===null||cofins===null) return pending("requires_input","Informe os dois saldos em reais; use zero somente se confirmado.");
  return {status:"preview",official:false,balanceBrl:(pis+cofins)/100};
}

export type ImportStockInput = {
  eligibility:""|"cumulative_resale"|"other_review"|"not_eligible";
  conditionsConfirmed:boolean; appropriationDate:string; pisPaid:string; cofinsPaid:string; cofinsAdditionalPaid:string;
};
export type ImportStockResult= Pending|{status:"preview";official:false;creditBrl:number;
  installments:{month:string;estimatedBrl:number}[]};
export function assessImportStock(input:ImportStockInput):ImportStockResult {
  if(!input||!input.eligibility) return pending("requires_input","Selecione a hipótese de enquadramento.");
  if(input.eligibility!=="cumulative_resale") return pending("manual_review","Esta hipótese não está homologada na prévia. Não foi atribuído crédito.");
  if(input.conditionsConfirmed!==true) return pending("requires_input","Confirme todos os critérios do estoque e da documentação.");
  if(!validDate(input.appropriationDate)||input.appropriationDate<"2027-01-01"||input.appropriationDate>"2027-06-30")
    return pending("requires_input","A apropriação deve ocorrer entre 01/01/2027 e 30/06/2027.");
  const pis=cents(input.pisPaid),cofins=cents(input.cofinsPaid),additional=cents(input.cofinsAdditionalPaid);
  if(pis===null||cofins===null||additional===null) return pending("requires_input","Informe os três valores documentados atribuíveis somente ao saldo de estoque elegível.");
  if(additional>cofins) return pending("requires_input","O adicional não pode superar o total de Cofins informado.");
  if(pis===0||cofins-additional===0) return pending("manual_review","Pagamento de contribuição principal igual a zero: verifique a elegibilidade e eventuais exclusões.");
  const total=pis+cofins-additional;
  const base=Math.floor(total/12),residue=total%12;
  const startMonth=Number(input.appropriationDate.slice(5,7));
  const installments=Array.from({length:12},(_,i)=>({month:new Date(Date.UTC(2027,startMonth+i,1)).toISOString().slice(0,7),estimatedBrl:(base+(i<residue?1:0))/100}));
  return {status:"preview",official:false,creditBrl:total/100,installments};
}
