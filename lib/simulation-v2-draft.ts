import { resolveImportAdditionCount } from "./import-declaration-period.ts";
import type { AutomotiveContributionContext } from "./automotive-contributions-2026.ts";
import type { AutomotiveIpiContext } from "./automotive-ipi-2026.ts";
import type { SavedSimulationRecord } from "./simulation-record.ts";

export type TTD = "409" | "410" | "77" | "none";
export type Destination = "commercial_resale" | "industrialization" | "use_consumption";
export type CompanyRegime = "" | "lucro-real" | "lucro-presumido" | "simples-nacional";
export type TriState = "" | "yes" | "no";

export type Item = {
  id: string;
  name: string;
  ncm: string;
  origin: string;
  quantity: number;
  fobUnit: number;
  weightKg: number;
  volumeM3: number;
  icms: number;
  exporter: string;
  iiExCode: string;
  ipiExCode: string;
  ipiBaseConfirmed: boolean;
  automotiveIpi?: AutomotiveIpiContext;
  automotiveContribution?: AutomotiveContributionContext;
  iiQuotaConfirmed: TriState;
  aeronauticalEligible: TriState;
  mercosurEuPreferenceRequested: TriState;
  mercosurEuOriginProofConfirmed: TriState;
  mercosurEuPreferentialIiRate: number | null;
  mercosurEuQuotaRequired: TriState;
  mercosurEuQuotaAvailable: TriState;
  mercosurEuVehicleQuotaAuthorized: TriState;
  ttd: TTD;
  destination: Destination;
  validConcession: boolean;
  importEntryInSC: boolean;
  industrializationInSC: boolean;
  sameNcmPositionAfterFractionation: boolean;
  decree2128Prohibited: boolean;
  targetMarginPercent: number;
};


export type EditableDraft = {
  name: string;
  date: string;
  destinationUf: string;
  exchange: number;
  freight: number;
  insurance: number;
  storage: number;
  otherBrl: number;
  transportMode: string;
  declarationType: string;
  additionsOverride: number | null;
  margin: number;
  companyTaxRegime: CompanyRegime;
  icmsTaxpayer: TriState;
  items: Item[];
  nextItemNumber: number;
};

type CopySource = Pick<SavedSimulationRecord, "name" | "input" | "result" | "server_execution">;
const INCOMPATIBLE = "Este estudo utiliza premissas incompatíveis com o editor atual. O histórico original foi preservado.";
function incompatible(): never { throw new Error(INCOMPATIBLE); }
function object(value: unknown): Record<string, unknown> {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return incompatible();
  return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: readonly string[]) {
  if (Object.keys(value).some(key => !allowed.includes(key))) incompatible();
}
function str(value: unknown): string {
  if (typeof value !== "string") return incompatible();
  return value;
}
function enumValue<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== "string" || !(choices as readonly string[]).includes(value)) return incompatible();
  return value as T;
}
function num(value: unknown, options: { positive?: boolean; max?: number; exclusive?: boolean } = {}): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (options.positive && value <= 0)) return incompatible();
  if (options.max != null && (options.exclusive ? value >= options.max : value > options.max)) return incompatible();
  return value;
}
function bool(value: unknown): boolean {
  if (typeof value !== "boolean") return incompatible();
  return value;
}
function triState(value: unknown): TriState {
  if (value === undefined) return "";
  return bool(value) ? "yes" : "no";
}
function optionalStr(value: unknown): string { return value === undefined ? "" : str(value); }

const OPERATION_KEYS = [
  "scenarioName", "date", "destinationUf", "exchange", "freight", "insurance",
  "storage", "otherBrl", "transportMode", "declarationType", "additions", "additionsMode",
  "targetMarginPercent", "companyTaxRegime", "icmsTaxpayer", "items",
] as const;
const ITEM_KEYS = [
  "itemId", "name", "ncm", "origin", "quantity", "weightKg", "volumeM3", "fobUnit", "icms",
  "exporter", "iiExCode", "ipiExCode", "ipiBaseConfirmed", "automotiveIpi", "automotiveContribution", "iiQuotaConfirmed", "aeronauticalEligible",
  "mercosurEuPreferenceRequested", "mercosurEuOriginProofConfirmed", "mercosurEuPreferentialIiRate",
  "mercosurEuQuotaRequired", "mercosurEuQuotaAvailable", "mercosurEuVehicleQuotaAuthorized", "ttd", "destination",
  "validConcession", "importEntryInSC", "industrializationInSC", "sameNcmPositionAfterFractionation",
  "decree2128Prohibited", "targetMarginPercent",
] as const;
const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

/** Copies only inputs the current form can represent faithfully. No result, execution or original ID is copied. */
export function restoreSimulationDraft(source: CopySource): EditableDraft {
  if (source.server_execution?.source !== "official_server" || source.result?.contract !== "importafacil-simulation-v2") incompatible();
  const input = object(source.input);
  keys(input, OPERATION_KEYS);
  if (!Array.isArray(input.items) || input.items.length === 0) incompatible();
  const additions=resolveImportAdditionCount(input.items.length,input.additions,input.additionsMode);
  if(!additions) incompatible();
  const originalDate = str(input.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(originalDate)) incompatible();
  const parsed = new Date(originalDate + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== originalDate) incompatible();
  const destinationUf = enumValue(input.destinationUf, UFS);
  const seen = new Set<string>();
  let maxItem = 0;
  const items: Item[] = input.items.map(value => {
    const i = object(value);
    keys(i, ITEM_KEYS);
    const id = str(i.itemId);
    if (!/^ITEM-\d+$/.test(id) || seen.has(id)) incompatible();
    const ordinal = Number(id.slice(5));
    if (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal >= Number.MAX_SAFE_INTEGER - 1) incompatible();
    // Generated IDs use a canonical padding scheme. Reject aliasing such as ITEM-01 and ITEM-001.
    if (id !== "ITEM-" + String(ordinal).padStart(3, "0")) incompatible();
    seen.add(id);
    maxItem = Math.max(maxItem, ordinal);
    const ttd = enumValue(i.ttd, ["none", "77", "409", "410"] as const);
    const validConcession = bool(i.validConcession);
    const importEntryInSC = bool(i.importEntryInSC);
    const industrializationInSC = bool(i.industrializationInSC);
    const sameNcmPositionAfterFractionation = bool(i.sameNcmPositionAfterFractionation);
    const decree2128Prohibited = bool(i.decree2128Prohibited);
    if (destinationUf !== "SC" && (ttd !== "none" || validConcession || importEntryInSC || industrializationInSC || !sameNcmPositionAfterFractionation || decree2128Prohibited)) incompatible();
    if (i.mercosurEuVehicleQuotaAuthorized !== undefined) bool(i.mercosurEuVehicleQuotaAuthorized);
    const ncm = str(i.ncm);
    const origin = str(i.origin);
    if (!/^\d{8}$/.test(ncm) || !origin.trim()) incompatible();
    let automotiveIpi: AutomotiveIpiContext | undefined;
    if (i.automotiveIpi !== undefined) {
      const a = object(i.automotiveIpi);
      keys(a, ["confirmed","propulsion","efficiency","powerKw","safety","recyclability"]);
      if (a.confirmed !== undefined) bool(a.confirmed);
      automotiveIpi = {
        confirmed: false,
        ...(a.propulsion !== undefined ? {propulsion: enumValue(a.propulsion, ["gasoline","diesel","ethanol","flex"] as const)} : {}),
        ...(a.efficiency !== undefined ? {efficiency: enumValue(a.efficiency, ["item2","item3","neither"] as const)} : {}),
        ...(a.powerKw !== undefined ? {powerKw: num(a.powerKw,{positive:true})} : {}),
        ...(a.safety !== undefined ? {safety: bool(a.safety)} : {}),
        ...(a.recyclability !== undefined ? {recyclability: enumValue(a.recyclability, ["item17","item18","neither"] as const)} : {}),
      };
    }
    if (i.automotiveContribution !== undefined) {
      const c = object(i.automotiveContribution);
      keys(c,["additionalCofins","cargoEligible","reductionTreatment","creditBeneficiary"]);
      if (c.additionalCofins !== undefined) enumValue(c.additionalCofins,["applies","not_applies"] as const);
      if (c.cargoEligible !== undefined) bool(c.cargoEligible);
      if (c.reductionTreatment !== undefined) enumValue(c.reductionTreatment,["statutory","lc224"] as const);
      if (c.creditBeneficiary !== undefined) enumValue(c.creditBeneficiary,["own_importer","account_order_beneficiary","not_entitled"] as const);
    }
    // Specific fiscal confirmations do not transfer to a new operation.
    return {
      id, name: str(i.name), ncm, origin,
      quantity: num(i.quantity, { positive: true }),
      weightKg: num(i.weightKg), volumeM3: num(i.volumeM3), fobUnit: num(i.fobUnit),
      icms: num(i.icms, { max: 100, exclusive: true }),
      exporter: optionalStr(i.exporter), iiExCode: optionalStr(i.iiExCode), ipiExCode: optionalStr(i.ipiExCode),
      ipiBaseConfirmed: bool(i.ipiBaseConfirmed),
      ...(automotiveIpi ? {automotiveIpi} : {}),
      iiQuotaConfirmed: triState(i.iiQuotaConfirmed),
      aeronauticalEligible: triState(i.aeronauticalEligible),
      mercosurEuPreferenceRequested: triState(i.mercosurEuPreferenceRequested),
      mercosurEuOriginProofConfirmed: triState(i.mercosurEuOriginProofConfirmed),
      mercosurEuPreferentialIiRate: i.mercosurEuPreferentialIiRate == null ? null : num(i.mercosurEuPreferentialIiRate, { max: 100 }),
      mercosurEuQuotaRequired: triState(i.mercosurEuQuotaRequired),
      mercosurEuQuotaAvailable: triState(i.mercosurEuQuotaAvailable),
      // A duplicate is a new operation: never carry over a license authorization.
      mercosurEuVehicleQuotaAuthorized: "",
      ttd, destination: enumValue(i.destination, ["commercial_resale", "industrialization", "use_consumption"] as const),
      validConcession, importEntryInSC, industrializationInSC, sameNcmPositionAfterFractionation, decree2128Prohibited,
      targetMarginPercent: num(i.targetMarginPercent, { max: 100, exclusive: true }),
    };
  });
  const scenarioName = str(input.scenarioName);
  const sourceName = (source.name || scenarioName || "Simulação").trim() || "Simulação";
  const copySuffix = " - cópia";
  return {
    name: sourceName.slice(0, 200 - copySuffix.length) + copySuffix,
    date: originalDate, destinationUf,
    exchange: num(input.exchange, { positive: true }),
    freight: num(input.freight), insurance: num(input.insurance),
    storage: num(input.storage), otherBrl: num(input.otherBrl),
    transportMode: enumValue(input.transportMode, ["maritime_long_course", "cabotage", "air", "road", "rail", "not_informed"] as const),
    declarationType: enumValue(input.declarationType, ["di", "duimp"] as const),
    additionsOverride: additions.mode==="manual"?additions.count:null,
    margin: num(input.targetMarginPercent, { max: 100, exclusive: true }),
    companyTaxRegime: enumValue(input.companyTaxRegime, ["lucro-real", "lucro-presumido", "simples-nacional"] as const),
    icmsTaxpayer: bool(input.icmsTaxpayer) ? "yes" : "no",
    items, nextItemNumber: maxItem + 1,
  };
}
export function canDuplicateSimulation(source: CopySource): boolean {
  try { restoreSimulationDraft(source); return true; } catch { return false; }
}
export const isSimulationRecordId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);


