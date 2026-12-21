import { validateTributaryInput } from "./tributary-validation.ts";
import { resolveCofinsImport2026 } from "./federal-2026-import-rules.ts";
import { resolveFederalII2026, type FederalIIResolution } from "./federal-ii-2026-rules.ts";
import { validateFederal2026Foundation } from "./federal-2026-foundation-catalog.ts";

export type TributaryOperation = {
  valorAduaneiro: number;
  iiRate: number;
  ipiRate: number;
  pisImportRate: number;
  cofinsImportRate: number;
  contributionBaseReductionPercent?: number;
  icmsRate: number;
  otherBrl?: number;
  icmsTaxableAdditionsBrl?: number;
  importDate?: `${number}-${number}-${number}`;
  cofinsReducedBenefit?: boolean;
  cofinsAdditional060?: boolean;
  iiLegalFoundation?: string;
  iiBenefitKind?: "none" | "reduced_rate" | "exemption" | "suspension";
  iiCoveredByLC224?: boolean;
  iiExceptionToLC224?: boolean;
  iiReducedRate?: number;
  federalLegalFoundation?: string;
  federalForProfit?: boolean;
};

export type TaxLine = {
  base: number;
  rate: number;
  calculated: number;
  /** Backward-compatible monetary alias consumed by the memory/UI layer. */
  value: number;
  due: number;
  payable: number;
  displayRate?: number;
};

export type TributaryResult = {
  valorAduaneiro: number;
  ii: TaxLine;
  ipi: TaxLine;
  pisImport: TaxLine;
  cofinsImport: TaxLine;
  icms: TaxLine;
  other: number;
  icmsTaxableAdditions: number;
  totalTributos: number;
  desembolsoTributario: number;
  federal2026?: {
    cofinsEffectiveRate: number;
    cofinsDisplayRate: number;
    cofinsRule: string;
    ii?: FederalIIResolution;
    foundation?: { code: string; warnings: string[] };
  };
};

const pct = (value: number) => value / 100;

const taxLine = (base: number, rate: number, calculated: number, displayRate?: number): TaxLine => ({
  base,
  rate,
  calculated,
  value: calculated,
  due: calculated,
  payable: calculated,
  ...(displayRate === undefined ? {} : { displayRate }),
});

export function calculateTributaryOperation(o: TributaryOperation): TributaryResult {
  const validation = validateTributaryInput(o);
  if (!validation.valid) {
    throw new Error(`Dados tributários inválidos: ${validation.issues.map((issue) => `${issue.field}: ${issue.message}`).join("; ")}`);
  }

  const valorAduaneiro = o.valorAduaneiro;
  const other = o.otherBrl ?? 0;
  const icmsTaxableAdditions = o.icmsTaxableAdditionsBrl ?? 0;

  const iiResolution = o.importDate
    ? resolveFederalII2026({
        date: o.importDate,
        statutoryRate: o.iiRate,
        legalFoundation: o.iiLegalFoundation,
        benefitKind: o.iiBenefitKind ?? "none",
        coveredByLC224: o.iiCoveredByLC224,
        exceptionToLC224: o.iiExceptionToLC224,
        reducedRate: o.iiReducedRate,
      })
    : null;
  const iiRatePercent = iiResolution?.effectiveRate ?? o.iiRate;
  const iiRate = pct(iiRatePercent);
  const iiValue = valorAduaneiro * iiRate;
  const ii = taxLine(valorAduaneiro, iiRate, iiValue);

  const ipiBase = valorAduaneiro + iiValue;
  const ipiRate = pct(o.ipiRate);
  const ipiValue = ipiBase * ipiRate;
  const ipi = taxLine(ipiBase, ipiRate, ipiValue);

  const reduction = o.contributionBaseReductionPercent ?? 0;
  if (!Number.isFinite(reduction) || reduction < 0 || reduction > 100) throw new Error("Redução da base de PIS/Cofins inválida.");
  const pisCofinsBase = valorAduaneiro * (1 - reduction / 100);
  const pisRate = pct(o.pisImportRate);
  const pisValue = pisCofinsBase * pisRate;
  const pisImport = taxLine(pisCofinsBase, pisRate, pisValue);

  const cofinsRule = o.importDate
    ? resolveCofinsImport2026({ date: o.importDate, standardRate: o.cofinsImportRate, reducedBenefit: o.cofinsReducedBenefit, additional060: o.cofinsAdditional060 })
    : { effectiveRate: o.cofinsImportRate, displayRate: o.cofinsImportRate, reason: "standard" as const };
  const cofinsRate = pct(cofinsRule.effectiveRate);
  const cofinsValue = pisCofinsBase * cofinsRate;
  const cofinsImport = taxLine(pisCofinsBase, cofinsRate, cofinsValue, cofinsRule.displayRate);

  const icmsRate = pct(o.icmsRate);
  const icmsPreBase = valorAduaneiro + iiValue + ipiValue + pisValue + cofinsValue + icmsTaxableAdditions;
  const icmsBase = icmsPreBase / (1 - icmsRate);
  const icmsValue = icmsBase * icmsRate;
  const icms = taxLine(icmsBase, icmsRate, icmsValue);

  const totalTributos = ii.payable + ipi.payable + pisImport.payable + cofinsImport.payable + icms.payable;
  const foundationValidation = o.federalLegalFoundation
    ? validateFederal2026Foundation({ code: o.federalLegalFoundation, forProfit: o.federalForProfit, tax: "IPI" })
    : undefined;

  return {
    valorAduaneiro, ii, ipi, pisImport, cofinsImport, icms, other, icmsTaxableAdditions,
    totalTributos, desembolsoTributario: totalTributos,
    federal2026: o.importDate
      ? {
          cofinsEffectiveRate: cofinsRule.effectiveRate,
          cofinsDisplayRate: cofinsRule.displayRate,
          cofinsRule: cofinsRule.reason,
          ii: iiResolution ?? undefined,
          foundation: foundationValidation && o.federalLegalFoundation
            ? { code: o.federalLegalFoundation, warnings: foundationValidation.warnings }
            : undefined,
        }
      : undefined,
  };
}

