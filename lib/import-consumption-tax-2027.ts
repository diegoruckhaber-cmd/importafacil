/**
 * Isolated 2027 foundation, NOT a homologated end-to-end import calculation.
 * Values are BRL integer cents; rates are basis points (100 bps = 1%).
 * Only material goods with explicitly resolved standard treatment qualify.
 */
export const IMPORT_CONSUMPTION_2027 = Object.freeze({
  validFrom: "2027-01-01", validUntil: "2027-12-31",
  cbsReferenceBps: 1050, cbsTransitionReductionBps: 10,
  cbsStandardBps: 1040, ibsStateBps: 5, ibsMunicipalBps: 5,
  sources: [
    "https://legis.senado.gov.br/norma/44612226/publicacao/44616287",
    "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm",
    "https://normas.leg.br/?urn=urn%3Alex%3Abr%3Afederal%3Alei.complementar%3A2025-01-16%3B214%21art347"
  ] as const
});
export type ImportBase2027 = {
  customsValue: number; ii: number; selectiveTax: number; siscomex: number;
  afrmm: number; cideFuel: number; antidumping: number;
  countervailing: number; safeguard: number; otherQualifyingLevies: number;
};
export type ConsumptionTax2027Input = {
  date: string;
  // Caller must establish coverage independently; no NCM is inferred here.
  treatment: "standard_confirmed" | "unresolved" | "special";
  baseCents: ImportBase2027;
};
function is2027Date(date: string) {
  if (typeof date !== "string" || !/^2027-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + "T00:00:00Z");
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0, 10) === date;
}
const baseKeys = ["customsValue","ii","selectiveTax","siscomex","afrmm","cideFuel","antidumping","countervailing","safeguard","otherQualifyingLevies"] as const;
export function calculateConsumptionImport2027(input: ConsumptionTax2027Input) {
  if (!is2027Date(input.date)) return { status: "blocked" as const, reason: "unsupported_date" };
  if (input.treatment !== "standard_confirmed") return { status: "blocked" as const, reason: "unresolved_treatment" };
  const values = baseKeys.map(key => input.baseCents?.[key]);
  if (values.some(v => !Number.isSafeInteger(v) || v < 0)) return { status: "blocked" as const, reason: "invalid_or_missing_base" };
  // A nonzero CIDE on fuels requires explicit review of the specific fuel regime.
  if (input.baseCents.cideFuel !== 0) return { status: "blocked" as const, reason: "specific_fuel_regime" };
  const base = values.reduce((sum, value) => sum + BigInt(value), BigInt(0));
  if (base > BigInt(Number.MAX_SAFE_INTEGER)) return { status: "blocked" as const, reason: "base_overflow" };
  // Separate amounts for each tax component, rounded to cents for the estimate.
  const tax = (bps: number) => Number((base * BigInt(bps) + BigInt(5000)) / BigInt(10000));
  const cbs = tax(IMPORT_CONSUMPTION_2027.cbsStandardBps);
  const ibsState = tax(IMPORT_CONSUMPTION_2027.ibsStateBps);
  const ibsMunicipal = tax(IMPORT_CONSUMPTION_2027.ibsMunicipalBps);
  return {
    status: "estimated_component" as const, version: "lc214-res61-2026-standard-2027-v1",
    baseCents: Number(base), cbsCents: cbs, ibsStateCents: ibsState,
    ibsMunicipalCents: ibsMunicipal, ibsCents: ibsState + ibsMunicipal,
    totalCents: cbs + ibsState + ibsMunicipal,
    rates: IMPORT_CONSUMPTION_2027, legalBasis: ["LC 214/2025 arts. 67, 69-71, 344, 347", "Resolução do Senado 61/2026 art. 1º"],
  };
}
export type ImportCreditEvidence2027 = {
  regime: "regular" | "simples_das" | "unknown";
  // Business use is not equivalent to personal use; classification is separate.
  eligibility: "confirmed" | "barred" | "unknown";
  documentation: "confirmed" | "unknown";
  paidCbsCents: number | null; paidIbsCents: number | null;
};
export function analyzePaidConsumptionImportCredits2027(input: ImportCreditEvidence2027) {
  if (input.regime === "simples_das" || input.eligibility === "barred") return {status:"not_creditable" as const, cbsCents:0, ibsCents:0};
  const valid = (v: number | null): v is number => v !== null && Number.isSafeInteger(v) && v >= 0;
  if (input.regime !== "regular" || input.eligibility !== "confirmed" || input.documentation !== "confirmed" || !valid(input.paidCbsCents) || !valid(input.paidIbsCents)) return {status:"requires_validation" as const, cbsCents:null, ibsCents:null};
  return {status:"estimated_credit" as const, cbsCents:input.paidCbsCents, ibsCents:input.paidIbsCents};
}
