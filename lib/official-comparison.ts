import type { SavedSimulationRecord } from "./simulation-record.ts";

export function comparisonMoney(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
const signedMoney = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;

/** Only final, server-generated V2 snapshots may enter a cost comparison. */
export function officialComparisonEligible(record: SavedSimulationRecord): boolean {
  const result = record.result;
  const gross = comparisonMoney(result?.summary?.grossDisbursementBrl ?? result?.summary?.landedCostBrl);
  return record.server_execution?.source === "official_server" &&
    result?.contract === "importafacil-simulation-v2" &&
    ["calculated", "alert"].includes(result?.status) &&
    gross !== null && gross > 0;
}

export function compareOfficialScenarios(records: SavedSimulationRecord[]) {
  const eligible = records.filter(officialComparisonEligible);
  if (eligible.length < 2 || eligible.length > 4 || new Set(eligible.map(x => x.id)).size !== eligible.length) throw new Error("Selecione de duas a quatro simulações oficiais calculadas.");
  return eligible.map(record => {
    const r = record.result, s = r.summary;
    const items: any[] = Array.isArray(r.items) ? r.items : [];
    const quantity = items.length > 0 && items.every(x => typeof x.quantity === "number" && Number.isFinite(x.quantity) && x.quantity > 0)
      ? items.reduce((total, x) => total + x.quantity, 0) : null;
    return {
      id: record.id,
      name: record.name || record.input?.scenarioName || "Simulação V2",
      status: r.status,
      itemCount: items.length,
      quantity,
      merchandiseBrl: comparisonMoney(s.merchandiseBrl),
      customsValueBrl: comparisonMoney(s.customsValueBrl),
      importTaxesBrl: comparisonMoney(s.importTaxesBrl),
      defenseCommercialBrl: comparisonMoney(s.defenseCommercialBrl),
      icmsImportSavingsBrl: comparisonMoney(s.icmsImportSavingsBrl),
      grossDisbursementBrl: comparisonMoney(s.grossDisbursementBrl ?? s.landedCostBrl)!,
      recoverableCreditsBrl: comparisonMoney(s.recoverableTaxCreditsBrl),
      economicNetCostBrl: comparisonMoney(s.economicNetCostBrl),
      targetRevenueBrl: comparisonMoney(s.targetRevenueBrl),
      estimatedProfitBrl: signedMoney(s.estimatedProfitBrl),
      attentionPoints: Array.isArray(r.attentionPoints) ? r.attentionPoints.filter((x: unknown) => typeof x === "string") as string[] : [],
    };
  }).sort((a,b) => a.grossDisbursementBrl - b.grossDisbursementBrl);
}
