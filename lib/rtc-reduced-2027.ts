/** Isolated scenarios only. No automatic product classification or official
 * total import cost. The caller must establish legal eligibility separately.
 */
import { IMPORT_CONSUMPTION_2027, calculateConsumptionImport2027, type ImportBase2027 } from "./import-consumption-tax-2027.ts";
export type ReducedRTCInput = {
  date:string; baseCents:ImportBase2027;
  reductionPercent: 60 | 100;
  evidence: { eligibilityConfirmed:boolean; conflictingTreatments:boolean; legalBasis:string; ncm:string };
};
export function estimateReducedRTC2027(input:ReducedRTCInput) {
  const e=input.evidence;
  if (!e || e.eligibilityConfirmed!==true || e.conflictingTreatments!==false ||
      typeof e.ncm!=="string" || !/^\d{8}$/.test(e.ncm) ||
      typeof e.legalBasis!=="string" || !e.legalBasis.trim() ||
      ![60,100].includes(input.reductionPercent)) return {status:"blocked" as const,reason:"unresolved_treatment"};
  const standard=calculateConsumptionImport2027({date:input.date,treatment:"standard_confirmed",baseCents:input.baseCents});
  if(standard.status!=="estimated_component") return standard;
  const remaining=100-input.reductionPercent;
  const rules=IMPORT_CONSUMPTION_2027;
  // Use unrounded proportional rates, then round each monetary component.
  const amount=(bps:number)=>Number((BigInt(standard.baseCents)*BigInt(bps)*BigInt(remaining)+BigInt(500000))/BigInt(1000000));
  const cbsCents=amount(rules.cbsStandardBps),ibsStateCents=amount(rules.ibsStateBps),ibsMunicipalCents=amount(rules.ibsMunicipalBps);
  return {status:"estimated_reduced_component" as const,baseCents:standard.baseCents,
    cbsCents,ibsStateCents,ibsMunicipalCents,ibsCents:ibsStateCents+ibsMunicipalCents,totalCents:cbsCents+ibsStateCents+ibsMunicipalCents,
    ratesPercent:{cbs:rules.cbsStandardBps*remaining/10000,ibsState:rules.ibsStateBps*remaining/10000,ibsMunicipal:rules.ibsMunicipalBps*remaining/10000},
    legalBasis:["LC 214/2025 art. 71, art. 344 parágrafo único I, art. 347 §1º I",e.legalBasis],version:"2027-reduced-scenario-v1"};
}
