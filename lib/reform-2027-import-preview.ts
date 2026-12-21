/**
 * Stage 111: arithmetic preview only, intentionally independent from the
 * official V2/import-cost engine, persistence and PDF. Legal snapshot
 * 2026-12-21; no NCM-specific entitlement is inferred.
 */
export const REFORM_2027_SOURCES = {
  law: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm",
  senate: "https://legis.senado.leg.br/norma/44612226/publicacao/44616287",
  classification: "https://dfe-portal.svrs.rs.gov.br/Cff/ClassificacaoTributaria",
  siscomex: "https://www.gov.br/siscomex/pt-br/noticias/noticias-siscomex-importacao/Comunicados/importacao-no-2026-100",
} as const;

export const REFORM_2027_RATES = {
  referenceCbsPercent: 10.5, transitionCbsReductionPP: 0.1,
  cbsPercent: 10.4, ibsStatePercent: 0.05, ibsMunicipalPercent: 0.05,
  validFrom: "2027-01-01", validTo: "2027-12-31", reviewedOn: "2026-12-21",
} as const;

export const REFORM_2027_BASE_FIELDS = [
  { key:"customsValue", label:"Valor aduaneiro", legal:"art. 69, caput" },
  { key:"ii", label:"Imposto de Importação (II)", legal:"art. 69, I" },
  { key:"selectiveTax", label:"Imposto Seletivo (IS)", legal:"art. 69, II" },
  { key:"siscomex", label:"Taxa Siscomex", legal:"art. 69, III" },
  { key:"afrmm", label:"AFRMM", legal:"art. 69, IV" },
  { key:"cide", label:"Cide-Combustíveis", legal:"art. 69, V" },
  { key:"antidumping", label:"Direitos antidumping", legal:"art. 69, VI" },
  { key:"countervailing", label:"Direitos compensatórios", legal:"art. 69, VII" },
  { key:"safeguards", label:"Medidas de salvaguarda", legal:"art. 69, VIII" },
  { key:"otherStatutoryCharges", label:"Outros tributos, taxas e direitos incidentes", legal:"art. 69, IX" },
] as const;

export type Reform2027BaseKey = typeof REFORM_2027_BASE_FIELDS[number]["key"];
export type Reform2027PreviewInput = {
  registrationDate: string;
  releaseDate: string;
  ncm: string;
  classificationConfirmed: boolean;
  amounts: Record<Reform2027BaseKey,string>;
};
export type Reform2027PreviewResult =
  | { status:"requires_input"|"out_of_scope"; issues:string[]; official:false }
  | { status:"preview"; official:false; classification:"000001"; ncm:string;
      registrationDate:string; releaseDate:string;
      baseBrl:number; cbsBrl:number; ibsStateBrl:number; ibsMunicipalBrl:number;
      ibsBrl:number; totalCbsIbsBrl:number; rates:typeof REFORM_2027_RATES };

export function emptyReform2027Amounts(): Record<Reform2027BaseKey,string> {
  return Object.fromEntries(REFORM_2027_BASE_FIELDS.map(f=>[f.key,""])) as Record<Reform2027BaseKey,string>;
}

function validIsoDate(value: unknown): value is string {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date=new Date(value+"T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10)===value;
}

function in2027(value:string) {
  return value>=REFORM_2027_RATES.validFrom && value<=REFORM_2027_RATES.validTo;
}

// Exact cent input, no ambiguous grouping, negative numbers, exponent notation
// or implicit zero for missing amounts. Cap at R$10bn per component to keep
// integer multiplications exact and reject accidental input overflow.
function cents(raw:unknown): number|null {
  if(typeof raw!=="string" || !/^\d{1,11}(?:[,.]\d{1,2})?$/.test(raw.trim())) return null;
  const [whole,decimal=""]=raw.trim().split(/[,.]/);
  const result=Number(whole)*100+Number(decimal.padEnd(2,"0"));
  return Number.isSafeInteger(result) && result<=1_000_000_000_000 ? result : null;
}

export function calculateReform2027ImportPreview(input:Reform2027PreviewInput):Reform2027PreviewResult {
  const invalid=(status:"requires_input"|"out_of_scope",issues:string[]):Reform2027PreviewResult=>({status,issues,official:false});
  if(!input || !validIsoDate(input.registrationDate) || !validIsoDate(input.releaseDate)) return invalid("requires_input",["Informe datas válidas de registro e de liberação."]);
  if(input.releaseDate<input.registrationDate) return invalid("requires_input",["A liberação não pode anteceder o registro."]);
  if(!in2027(input.registrationDate) || !in2027(input.releaseDate)) return invalid("out_of_scope",["A prévia contempla somente registro e liberação em 2027. Operações na virada de exercício exigem análise de transição."]);
  const issues:string[]=[];
  if(typeof input.ncm!=="string" || !/^\d{8}$/.test(input.ncm)) issues.push("Informe uma NCM de 8 dígitos (a classificação não é validada automaticamente).");
  if(input.classificationConfirmed!==true) issues.push("Confirme a tributação integral CBS/IBS (cClassTrib 000001) deste item conforme o tratamento oficial.");
  let base=0;
  for(const f of REFORM_2027_BASE_FIELDS) {
    const v=cents(input.amounts?.[f.key]);
    if(v===null || (f.key==="customsValue" && v===0)) issues.push(f.label+": informe valor válido em reais"+(f.key==="customsValue"?", maior que zero.":"; use 0 apenas se não incidir."));
    else base+=v;
  }
  // An extra component is never silently included or ignored; callers cannot
  // accidentally enter IPI, ICMS, ISS, PIS/Cofins or operational expenses.
  if(input.amounts && Object.keys(input.amounts).some(k=>!REFORM_2027_BASE_FIELDS.some(f=>f.key===k))) issues.push("Há componentes não previstos no art. 69. Revise a composição da base.");
  if(issues.length) return invalid("requires_input",issues);
  // Individual estimated tributes rounded half-up to cents. The official
  // TTCE rounding and event/payment reconciliation are not yet homologated.
  const cbs=Math.floor((base*104+500)/1000);
  const ibsState=Math.floor((base+1000)/2000);
  const ibsMunicipal=Math.floor((base+1000)/2000);
  return {status:"preview",official:false,classification:"000001",ncm:input.ncm,
    registrationDate:input.registrationDate,releaseDate:input.releaseDate,
    baseBrl:base/100,cbsBrl:cbs/100,ibsStateBrl:ibsState/100,ibsMunicipalBrl:ibsMunicipal/100,
    ibsBrl:(ibsState+ibsMunicipal)/100,totalCbsIbsBrl:(cbs+ibsState+ibsMunicipal)/100,rates:REFORM_2027_RATES};
}
