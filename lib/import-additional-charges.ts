import { estimateSiscomexFee, supportsSiscomexFeeDate, SISCOMEX_FEE_DATE_MESSAGE, assessImportDeclaration, importDeclarationMessage, SISCOMEX_FEE_BASIS, SISCOMEX_FEE_RULE_ID, SISCOMEX_FEE_VALID_FROM, SISCOMEX_FEE_SOURCE, type AdditionsMode } from "./import-declaration-period.ts";

export type ImportTransportMode = "maritime_long_course" | "cabotage" | "air" | "road" | "rail" | "not_informed";
export type ImportDeclarationType = "di" | "duimp";

export type ImportAdditionalChargesInput = {
  freightBrl: number;
  transportMode: ImportTransportMode;
  declarationType: ImportDeclarationType;
  additions?: number;
  date?: string;
  additionsMode?: AdditionsMode;
};

export type ImportAdditionalChargesResult = {
  afrmmRate: number;
  afrmmBrl: number;
  siscomexBrl: number;
  warnings: string[];
  siscomexEstimate: { additions:number; mode:AdditionsMode; ruleId:string; validFrom:string; sourceUrl:string; legalBasis:string; amountBrl:number };
};

/** Shared federal/import charges used by state import calculations. */
export function resolveImportAdditionalCharges(input: ImportAdditionalChargesInput): ImportAdditionalChargesResult {
  const afrmmApplicable = input.transportMode === "maritime_long_course" || input.transportMode === "cabotage";
  const afrmmRate = afrmmApplicable ? 0.08 : 0;
  const afrmmBrl = Math.max(0, input.freightBrl) * afrmmRate;
  if(input.date!==undefined && !supportsSiscomexFeeDate(input.date))throw new Error(SISCOMEX_FEE_DATE_MESSAGE);
  const declarationStatus=assessImportDeclaration(input.date,input.declarationType);
  if(declarationStatus!=="supported")throw new Error(importDeclarationMessage(declarationStatus));
  const additions=input.additions??1;
  const siscomexBrl=estimateSiscomexFee(additions);
  const mode=input.additionsMode??"auto";
  const warnings:string[]=[];
  if(input.transportMode==="not_informed") warnings.push("Modal de transporte não informado; AFRMM não calculado.");
  warnings.push(mode==="manual"
    ? "Taxa Siscomex estimada com a quantidade de adições informada; confirme o total efetivo no documento de registro."
    : "Taxa Siscomex estimada com uma adição por item do estudo; confira o agrupamento efetivo na declaração (DUIMP: aba Resumo).");
  if(input.date===undefined) warnings.push("Taxa Siscomex: referência da tabela de 01/06/2021, sem data de registro informada. Não constitui validação histórica.");
  return {afrmmRate,afrmmBrl,siscomexBrl,warnings,siscomexEstimate:{additions,mode,ruleId:SISCOMEX_FEE_RULE_ID,validFrom:SISCOMEX_FEE_VALID_FROM,sourceUrl:SISCOMEX_FEE_SOURCE,legalBasis:SISCOMEX_FEE_BASIS,amountBrl:siscomexBrl}};
}
