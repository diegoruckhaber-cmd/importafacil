import fs from "node:fs";
import {resolveAutomotiveContributions2026, type AutomotiveContributionContext, type AutomotiveContributionResolution} from "./automotive-contributions-2026.ts";
import { isAutomotiveIpiNcm, automotiveIpiTreatments, calculateAutomotiveIpi2026, AUTOMOTIVE_IPI_SOURCE, AUTOMOTIVE_IPI_START, AUTOMOTIVE_IPI_END, type AutomotiveIpiContext } from "./automotive-ipi-2026.ts";
import path from "node:path";
import { resolveCofinsImport2026 } from "./federal-2026-import-rules.ts";
import { resolveFederalII2026 } from "./federal-ii-2026-rules.ts";
import { resolveImportContributionRates } from "./import-contribution-rates.ts";
import decemberDelta from "../data/federal/review-delta-2026-12-10.json" with { type: "json" };

export type FederalResolutionStatus = "resolved" | "requires_input" | "not_found";
export type FederalSnapshotRecord = {
  tax: "II" | "IPI";
  kind: string;
  ncm?: string;
  ncmPrefix?: string;
  rate: number | null;
  description?: string | null;
  exCode?: string | null;
  quota?: number | string | null;
  quotaUnit?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  legalBasis?: string | null;
  observation?: string | null;
  requiresInput?: boolean;
  sheet?: string;
  row?: number;
  taxTreatment?: "RATE" | "NT";
  scopeCondition?: string;
  manualReviewRequired?: string;
};
export type FederalOfficialSnapshot = {
  schemaVersion: number;
  publicationStatus: string;
  snapshotDate?: string;
  sources: {
    mdic?: { published?: string; sourceUrl?: string };
    rfbTipi?: { updated?: string; sourceUrl?: string };
  };
  records: FederalSnapshotRecord[];
};
export type FederalResolvedComponent = {
  status: FederalResolutionStatus;
  rate: number | null;
  automatic: boolean;
  treatment?: string;
  taxTreatment?: "RATE" | "NT";
  legalBasis?: string;
  source?: string;
  sourceUrl?: string;
  warnings: string[];
  candidates: Array<Pick<FederalSnapshotRecord, "kind" | "rate" | "exCode" | "quota" | "quotaUnit" | "validFrom" | "validTo" | "description" | "legalBasis">>;
};
export type FederalTaxResolution = {
  ncm?: string;
  pisImportRate: number;
  cofinsImportRate: number;
  cofinsDisplayRate: number;
  automotiveContributions?: AutomotiveContributionResolution;
  iiRate: number | null;
  ipiRate: number | null;
  automatic: { pisImport: boolean; cofinsImport: boolean; ii: boolean; ipi: boolean };
  warnings: string[];
  sources: string[];
  blockingIssues: string[];
  ii: FederalResolvedComponent;
  ipi: FederalResolvedComponent;
  pisImport: { rate: number; automatic: boolean; source: string };
  cofinsImport: { rate: number; automatic: boolean; source: string };
  snapshot: { mdicPublished: string | null; tipiUpdated: string | null };
};

export type FederalTaxResolutionInput = {
  ncm?: string;
  date: `${number}-${number}-${number}` | string;
  iiExCode?: string;
  iiQuotaConfirmed?: boolean;
  ipiExCode?: string;
  ipiBaseConfirmed?: boolean;
  automotiveIpi?: AutomotiveIpiContext;
  automotiveContribution?: AutomotiveContributionContext;
  destination?: string;
  aeronauticalEligible?: boolean;
  statutoryIIRate?: number;
  reducedIIRate?: number;
  iiBenefitKind?: "none" | "reduced_rate" | "exemption" | "suspension";
  iiCoveredByLC224?: boolean;
  iiExceptionToLC224?: boolean;
  pisImportRate?: number;
  cofinsStandardRate?: number;
  cofinsReducedBenefit?: boolean;
  cofinsAdditional060?: boolean;
  ipiRate?: number;
};

const DEFAULT_SNAPSHOT_PATH = path.join(process.cwd(), "data", "federal", "official-snapshot-2026-09-08.json");
const TEMPORARY_KINDS = new Set(["SUPPLY_SHORTAGE", "LETEC", "LEBIT_BK", "WTO_CONCESSION", "DCC", "ACE14_AUTOMOTIVE", "LETEC_PLUS"]);
let cachedSnapshot: FederalOfficialSnapshot | null = null;

const normalizeNcm = (value?: string) => String(value ?? "").replace(/\D/g, "");
const normalizeEx = (value?: string) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const match = raw.match(/^(?:Ex\s*)?(\d{1,3})$/i);
  return match ? match[1].padStart(3, "0") : raw;
};
const activeOn = (record: FederalSnapshotRecord, date: string) => (!record.validFrom || date >= record.validFrom) && (!record.validTo || date <= record.validTo);
const compactCandidate = (record: FederalSnapshotRecord) => ({ kind: record.kind, rate: record.rate, exCode: record.exCode, quota: record.quota, quotaUnit: record.quotaUnit, validFrom: record.validFrom, validTo: record.validTo, description: record.description, legalBasis: record.legalBasis });
const uniqueRates = (records: FederalSnapshotRecord[]) => [...new Set(records.map((record) => record.rate).filter((rate): rate is number => typeof rate === "number" && Number.isFinite(rate)))];

export function loadFederalOfficialSnapshot(snapshotPath = process.env.FEDERAL_SNAPSHOT_PATH || DEFAULT_SNAPSHOT_PATH): FederalOfficialSnapshot {
  if (snapshotPath === DEFAULT_SNAPSHOT_PATH && cachedSnapshot) return cachedSnapshot;
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as FederalOfficialSnapshot;
  if (snapshot.schemaVersion < 4 || !Array.isArray(snapshot.records)) throw new Error("Snapshot federal oficial incompatível: schemaVersion 4 é obrigatório.");
  if (snapshotPath === DEFAULT_SNAPSHOT_PATH) cachedSnapshot = snapshot;
  return snapshot;
}

function component(status: FederalResolutionStatus, rate: number | null, warnings: string[], records: FederalSnapshotRecord[], options: Partial<FederalResolvedComponent> = {}): FederalResolvedComponent {
  return { status, rate, automatic: status === "resolved" && options.automatic !== false, warnings, candidates: records.map(compactCandidate), ...options };
}

function resolveBaseII(records: FederalSnapshotRecord[]): FederalResolvedComponent {
  const applied = records.filter((record) => record.kind === "BRAZIL_APPLIED" && typeof record.rate === "number");
  const base = applied.length ? applied : records.filter((record) => record.kind === "TEC" && typeof record.rate === "number");
  if (!base.length) return component("not_found", null, ["II não localizado no snapshot oficial para esta NCM."], []);
  const rates = uniqueRates(base);
  if (rates.length !== 1) return component("requires_input", null, ["A tarifa-base de II possui tratamentos concorrentes no snapshot oficial; nenhuma alíquota foi escolhida por ordem de linha."], base);
  const legal = [...new Set(base.map((record) => record.legalBasis).filter(Boolean))].join("; ");
  return component("resolved", rates[0], [], base, { treatment: applied.length ? "BRAZIL_APPLIED" : "TEC", legalBasis: legal || (applied.length ? "MDIC — Anexo II" : "MDIC — Anexo I") });
}

function resolveII(snapshot: FederalOfficialSnapshot, ncm: string, date: string, input: FederalTaxResolutionInput): FederalResolvedComponent {
  const exact = snapshot.records.filter((record) => record.tax === "II" && record.ncm === ncm);
  const base = resolveBaseII(exact);
  if (base.status !== "resolved") return { ...base, source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl };

  const aeronautical = snapshot.records.filter((record) => record.tax === "II" && record.kind === "AERONAUTICAL_SCOPE" && record.ncmPrefix && ncm.startsWith(record.ncmPrefix));
  const warnings = [...base.warnings];
  if (aeronautical.length && input.aeronauticalEligible !== false) warnings.push("A NCM aparece no escopo potencial do Anexo III (setor aeronáutico). O benefício setorial não foi presumido nem transformado em alíquota; valide o enquadramento se aplicável.");

  const activeSpecial = exact.filter((record) => TEMPORARY_KINDS.has(record.kind) && activeOn(record, date) && typeof record.rate === "number");
  // Letec+ quotas require origin/FTA eligibility beyond the current input contract.
  const letEcPlusQuotas = activeSpecial.filter(record => record.kind === "LETEC_PLUS" && record.quota != null);
  if (letEcPlusQuotas.length) return component("requires_input", null, ["LETEC+: validar origem, acordo comercial e alocação da quota antes do cálculo."], letEcPlusQuotas, { source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl });
  if (!activeSpecial.length) return { ...base, warnings, source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl };

  const eligible: FederalSnapshotRecord[] = [];
  const unresolved: FederalSnapshotRecord[] = [];
  const ex = normalizeEx(input.iiExCode);
  for (const record of activeSpecial) {
    let unresolvedCondition = false;
    if (record.exCode) {
      if (!ex) unresolvedCondition = true;
      else if (normalizeEx(record.exCode) !== ex) continue;
    }
    if (record.quota != null) {
      if (input.iiQuotaConfirmed === true) {
        // explicit quota eligibility/availability confirmation
      } else if (input.iiQuotaConfirmed === false) continue;
      else unresolvedCondition = true;
    }
    if (unresolvedCondition) unresolved.push(record);
    else eligible.push(record);
  }

  const eligibleRates = uniqueRates(eligible);
  if (eligibleRates.length > 1) return component("requires_input", null, ["Mais de um tratamento temporário de II está simultaneamente elegível com alíquotas diferentes. Valide o enquadramento legal antes de calcular."], eligible, { source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl });

  const chosenRate = eligibleRates.length === 1 ? eligibleRates[0] : base.rate;
  const unresolvedDifferent = unresolved.filter((record) => record.rate !== chosenRate);
  if (unresolvedDifferent.length) {
    const conditions = unresolvedDifferent.map((record) => `${record.kind}${record.exCode ? ` Ex ${record.exCode}` : ""}${record.quota != null ? ` quota ${record.quota}${record.quotaUnit ? ` ${record.quotaUnit}` : ""}` : ""}`).join("; ");
    return component("requires_input", null, [`A NCM possui tratamento temporário condicionado que pode alterar o II (${conditions}). Informe/valide Ex e quota; a tarifa-base não foi aplicada silenciosamente.`], [...eligible, ...unresolved], { source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl });
  }

  if (eligibleRates.length === 1) {
    const chosen = eligible.filter((record) => record.rate === chosenRate);
    return component("resolved", chosenRate, warnings, chosen, { treatment: [...new Set(chosen.map((record) => record.kind))].join("+"), legalBasis: [...new Set(chosen.map((record) => record.legalBasis).filter(Boolean))].join("; ") || undefined, source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl });
  }
  return { ...base, warnings, source: "MDIC Tarifas Vigentes", sourceUrl: snapshot.sources.mdic?.sourceUrl };
}

function resolveIPI(snapshot: FederalOfficialSnapshot, ncm: string, input: FederalTaxResolutionInput): FederalResolvedComponent {
  const records = snapshot.records.filter((record) => record.tax === "IPI" && record.ncm === ncm && typeof record.rate === "number");
  if (!records.length) return component("not_found", null, ["IPI não localizado na TIPI oficial para esta NCM."], [], { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
  if (isAutomotiveIpiNcm(ncm)) {
    // The ordinary TIPI resolver cannot infer the final automotive IPI.
    const reviewed = records.filter(record => record.kind === "TIPI_AUTOMOTIVE_2026");
    if (reviewed.length !== records.length) return component("requires_input", null, ["IPI automotivo: catálogo de bases e notas complementares não homologado nesta fonte."], records, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
    const result = calculateAutomotiveIpi2026(ncm, input.date, input.ipiExCode, input.ipiBaseConfirmed, input.automotiveIpi);
    const selected = result.rate === null ? reviewed : reviewed.filter(record => normalizeEx(record.exCode ?? "") === result.treatment?.ex);
    return component(result.rate === null ? "requires_input" : "resolved", result.rate, [result.reason], selected, {
      automatic: false, treatment: result.treatment?.note === "none" ? "TIPI_AUTOMOTIVE_BASE_2026" : "TIPI_AUTOMOTIVE_NC_2026",
      taxTreatment: "RATE", legalBasis: result.legalBasis, source: "RFB TIPI / Decreto 12.549/2025", sourceUrl: AUTOMOTIVE_IPI_SOURCE,
    });
  }
  const pending = records.find(record => record.manualReviewRequired);
  if (pending) return component("requires_input", null, [pending.manualReviewRequired!], records, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
  const base = records.filter((record) => !record.exCode);
  // Do not silently feed a rate outside the currently homologated calculation domain.
  if (records.some(record => Number(record.rate) > 100)) return component("requires_input", null, ["TIPI contém alíquota superior a 100%; tratamento ainda não homologado no motor de cálculo."], records, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
  const exRecords = records.filter((record) => Boolean(record.exCode));
  const baseRates = uniqueRates(base);
  if (baseRates.length !== 1) return component("requires_input", null, ["A TIPI possui mais de um tratamento-base para esta NCM; nenhuma alíquota foi escolhida por ordem de linha."], base, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });

  const requestedEx = normalizeEx(input.ipiExCode);
  if (requestedEx) {
    const matched = exRecords.filter((record) => normalizeEx(record.exCode ?? "") === requestedEx);
    if (matched.length) {
      const rates = uniqueRates(matched);
      if (rates.length !== 1) return component("requires_input", null, [`O EX ${requestedEx} da TIPI possui tratamentos concorrentes.`], matched, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
      return component("resolved", rates[0], [], matched, { treatment: `TIPI_EX_${requestedEx}`, taxTreatment: matched[0].taxTreatment, legalBasis: matched[0].legalBasis ?? undefined, source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
    }
    return component("requires_input", null, [`O EX ${requestedEx} não foi localizado na TIPI para esta NCM. Confirme o enquadramento.`], records, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
  }

  const materiallyDifferentEx = exRecords.filter((record) => record.rate !== baseRates[0] || record.taxTreatment !== base[0]?.taxTreatment);
  if (!requestedEx && materiallyDifferentEx.length && input.ipiBaseConfirmed !== true) return component("requires_input", null, ["A TIPI possui EX com tratamento diferente da alíquota geral desta NCM. Selecione o EX aplicável ou confirme que a mercadoria segue a regra geral da NCM."], records, { source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
  return component("resolved", baseRates[0], input.ipiBaseConfirmed === true && materiallyDifferentEx.length ? ["Regra geral da NCM confirmada pelo usuário; nenhum EX da TIPI foi aplicado."] : [], base, { automatic: input.ipiBaseConfirmed !== true, treatment: input.ipiBaseConfirmed === true ? "TIPI_BASE_CONFIRMED" : "TIPI_BASE", taxTreatment: base[0]?.taxTreatment, legalBasis: base[0]?.legalBasis ?? undefined, source: "RFB TIPI", sourceUrl: snapshot.sources.rfbTipi?.sourceUrl });
}

export function resolveFederalTaxesFromSnapshot(input: FederalTaxResolutionInput, snapshot: FederalOfficialSnapshot): FederalTaxResolution {
  const ncm = normalizeNcm(input.ncm);
  const date = String(input.date);
  const sources: string[] = [];
  const blockingIssues: string[] = [];

  let ii: FederalResolvedComponent;
  if (input.statutoryIIRate != null) {
    const legacy = resolveFederalII2026({ date: date as `${number}-${number}-${number}`, statutoryRate: input.statutoryIIRate, reducedRate: input.reducedIIRate, benefitKind: input.iiBenefitKind ?? "none", coveredByLC224: input.iiCoveredByLC224, exceptionToLC224: input.iiExceptionToLC224 });
    ii = component("resolved", legacy.payableRate, legacy.warning ? [legacy.warning] : [], [], { automatic: false, treatment: "EXPLICIT_OVERRIDE", legalBasis: legacy.source, source: legacy.source });
  } else if (ncm.length === 8) ii = resolveII(snapshot, ncm, date, input);
  else ii = component("not_found", null, ["II não resolvido automaticamente: informe uma NCM válida."], []);

  let ipi: FederalResolvedComponent;
  if (input.ipiRate != null) ipi = component("resolved", input.ipiRate, [], [], { automatic: false, treatment: "EXPLICIT_OVERRIDE", source: "Override explícito" });
  else if (ncm.length === 8) ipi = resolveIPI(snapshot, ncm, input);
  else ipi = component("not_found", null, ["IPI não resolvido automaticamente: informe uma NCM válida."], []);

  if (ii.status !== "resolved") blockingIssues.push(`ii_${ii.status}`);
  if (ipi.status !== "resolved") blockingIssues.push(`ipi_${ipi.status}`);
  if (ii.source) sources.push(ii.source);
  if (ipi.source) sources.push(ipi.source);

  const statutoryContributions = ncm.length === 8 ? resolveImportContributionRates(ncm) : { pisImportRate: 2.1, cofinsImportRate: 9.65, source: "Lei nº 10.865/2004 — alíquotas gerais" };
  const automotiveContributions = ncm.length === 8 ? resolveAutomotiveContributions2026(ncm,date,input.destination,input.automotiveContribution) : undefined;
  if (automotiveContributions?.status === "requires_input") blockingIssues.push("automotive_contributions_requires_input");
  const pisImportRate = automotiveContributions?.pisRate ?? input.pisImportRate ?? statutoryContributions.pisImportRate;
  let cofinsImportRate = automotiveContributions?.cofinsRate ?? input.cofinsStandardRate ?? statutoryContributions.cofinsImportRate;
  let cofinsDisplayRate = Math.round(cofinsImportRate * 100) / 100;
  if (!automotiveContributions && (input.cofinsReducedBenefit || input.cofinsAdditional060)) {
    const legacyCofins = resolveCofinsImport2026({ date: date as `${number}-${number}-${number}`, standardRate: input.cofinsStandardRate, reducedBenefit: input.cofinsReducedBenefit, additional060: input.cofinsAdditional060 });
    cofinsImportRate = legacyCofins.effectiveRate;
    cofinsDisplayRate = legacyCofins.displayRate;
  }
  sources.push(statutoryContributions.source);

  const warnings = [...ii.warnings, ...ipi.warnings, ...(automotiveContributions?.warnings ?? [])];
  return {
    ncm: ncm || undefined,
    pisImportRate,
    cofinsImportRate,
    cofinsDisplayRate,
    ...(automotiveContributions ? {automotiveContributions} : {}),
    iiRate: ii.rate,
    ipiRate: ipi.rate,
    automatic: { pisImport: !automotiveContributions && input.pisImportRate == null, cofinsImport: !automotiveContributions && input.cofinsStandardRate == null, ii: ii.automatic, ipi: ipi.automatic },
    warnings,
    sources: [...new Set(sources)],
    blockingIssues,
    ii,
    ipi,
    pisImport: { rate: pisImportRate, automatic: !automotiveContributions && input.pisImportRate == null, source: statutoryContributions.source },
    cofinsImport: { rate: cofinsImportRate, automatic: !automotiveContributions && input.cofinsStandardRate == null, source: statutoryContributions.source },
    snapshot: { mdicPublished: snapshot.sources.mdic?.published ?? null, tipiUpdated: snapshot.sources.rfbTipi?.updated ?? null },
  };
}

export function resolveFederalTaxes(input: FederalTaxResolutionInput): FederalTaxResolution {
  if (input.statutoryIIRate != null && input.ipiRate != null) {
    const empty: FederalOfficialSnapshot = { schemaVersion: 4, publicationStatus: "manual", sources: {}, records: [] };
    return resolveFederalTaxesFromSnapshot(input, empty);
  }
  const snapshot = loadFederalOfficialSnapshot();
  return resolveFederalTaxesFromSnapshot(input, process.env.FEDERAL_SNAPSHOT_PATH ? snapshot : applyAutomotiveIpiReview(input, applyDecemberFederalReview(input, snapshot)));
}

/** December source reconciliation is scoped to affected NCMs and the remaining
 *  2026 observation window; it does not certify historical rates or 2027.
 *  No old saved simulation or original snapshot is modified.
 */
export function applyDecemberFederalReview(input: FederalTaxResolutionInput, snapshot: FederalOfficialSnapshot): FederalOfficialSnapshot {
  const ncm = normalizeNcm(input.ncm);
  const date = String(input.date);
  if (!/^2026-12-(?:1[0-9]|2[0-9]|3[01])$/.test(date)) return snapshot;
  const delta = decemberDelta as unknown as { changes: { tax: "II" | "IPI"; code: string; candidate: FederalSnapshotRecord[] }[] };
  const changes = delta.changes.filter(change => change.code === ncm);
  if (!changes.length) return snapshot;
  const changedTaxes = new Set(changes.map(change => change.tax));
  const records = snapshot.records.filter(record => !(record.ncm === ncm && changedTaxes.has(record.tax)));
  for (const change of changes) {
    for (const record of change.candidate) {
      if (change.tax === "II") {
        records.push(record);
        continue;
      }
      // The consolidated TIPI contains base rates, but cannot establish all
      // product-specific complementary notes. Keep changed IPI entries visible
      // for review without treating their base rate as a final tax rate.
      records.push({
        ...record,
        legalBasis: "TIPI consolidada pela RFB até novembro/2026 — Decreto nº 11.158/2022 e alterações",
        manualReviewRequired: "IPI: registro alterado na TIPI de novembro/2026; validar vigência e notas complementares antes do cálculo oficial.",
      });
    }
  }
  return {
    ...snapshot,
    publicationStatus: "december-partial-review",
    records,
    sources: {
      ...snapshot.sources,
      ...(changedTaxes.has("II") ? { mdic: { ...snapshot.sources.mdic, published: "2026-12-10" } } : {}),
      // November is a publication month, not an invented day of issue.
      ...(changedTaxes.has("IPI") ? { rfbTipi: { ...snapshot.sources.rfbTipi, updated: "2026-11" } } : {}),
    },
  };
}


/** The exact reviewed base/EX rows must match the November TIPI reconciliation.
 * Never promote a newly changed candidate by NCM alone. */
export function applyAutomotiveIpiReview(input: FederalTaxResolutionInput, snapshot: FederalOfficialSnapshot): FederalOfficialSnapshot {
  const ncm = normalizeNcm(input.ncm);
  if (!isAutomotiveIpiNcm(ncm)) return snapshot;
  const delta = decemberDelta as unknown as { changes: { tax: "II" | "IPI"; code: string; candidate: FederalSnapshotRecord[] }[] };
  const candidate = delta.changes.find(c => c.tax === "IPI" && c.code === ncm)?.candidate ?? [];
  const expected = automotiveIpiTreatments(ncm);
  if (candidate.length !== expected.length || expected.some(t => candidate.filter(r => r.ncm === ncm && r.tax === "IPI" && r.taxTreatment === "RATE" && normalizeEx(r.exCode ?? "") === t.ex && r.rate === t.base).length !== 1)) return snapshot;
  return {
    ...snapshot,
    sources: {...snapshot.sources, rfbTipi: {...snapshot.sources.rfbTipi, updated: "2026-11"}},
    records: [
      ...snapshot.records.filter(r => !(r.tax === "IPI" && r.ncm === ncm)),
      ...candidate.map(r => ({...r, kind:"TIPI_AUTOMOTIVE_2026", validFrom:AUTOMOTIVE_IPI_START, validTo:AUTOMOTIVE_IPI_END, legalBasis:"TIPI / Decreto nº 12.549/2025"})),
    ],
  };
}

