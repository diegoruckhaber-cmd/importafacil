import { isMercosurEuVehicleQuotaNcm } from "./mercosur-eu-import-preference.ts";
import { assessImportTaxDate, importTaxDateMessage } from "./import-tax-period.ts";
import { assessImportDeclaration, importDeclarationMessage, supportsSiscomexFeeDate, SISCOMEX_FEE_DATE_MESSAGE, resolveImportAdditionCount, ADDITIONS_MESSAGE } from "./import-declaration-period.ts";
import { resolveFederalTaxes, type FederalTaxResolution } from "./federal-tax-resolution.ts";
import { analyzeImportTaxCredits2026, type CompanyTaxRegime, type GoodsApplication } from "./tax-profile.ts";
import {
  calculateUnifiedImportSimulation,
  applyMercosurEuFederalPreference,
  resolveVehicleQuotaTotal,
  type UnifiedImportItemInput,
  type UnifiedImportSimulationInput,
} from "./unified-import-simulation.ts";

export type SimulationV2Status = "calculated" | "alert" | "requires_input" | "blocked" | "unsupported";
export type SimulationV2IssueLevel = "warning" | "validation" | "blocking";

export type SimulationV2ItemInput = UnifiedImportItemInput & {
  targetMarginPercent?: number;
};

export type SimulationV2Input = Omit<UnifiedImportSimulationInput, "items"> & {
  scenarioName?: string;
  targetMarginPercent?: number;
  companyTaxRegime?: CompanyTaxRegime;
  icmsTaxpayer?: boolean;
  items: SimulationV2ItemInput[];
};

export type SimulationV2Issue = {
  code: string;
  level: SimulationV2IssueLevel;
  scope: "operation" | "item";
  itemId?: string;
  message: string;
};

const normalizeNcm = (value: string) => String(value ?? "").replace(/\D/g, "");

function normalizeMargin(value: number | undefined, fallback = 0) {
  const margin = value == null ? fallback : Number(value);
  if (!Number.isFinite(margin) || margin < 0 || margin >= 100) {
    throw new Error("Margem alvo deve ser maior ou igual a 0% e inferior a 100%.");
  }
  return margin;
}

function federalStatus(federal: FederalTaxResolution): SimulationV2Status {
  if (federal.ii.status === "not_found" || federal.ipi.status === "not_found") return "unsupported";
  if (federal.ii.status !== "resolved" || federal.ipi.status !== "resolved" || federal.automotiveContributions?.status === "requires_input") return "requires_input";
  return federal.warnings.length ? "alert" : "calculated";
}

function uniqueIssues(issues: SimulationV2Issue[]) {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.code}|${issue.level}|${issue.scope}|${issue.itemId ?? ""}|${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function userFacingIssues(issues: SimulationV2Issue[]) {
  const normalized = uniqueIssues(issues);
  return normalized.filter((issue) => {
    if (issue.code === "federal_requires_input" && issue.itemId) {
      return !normalized.some((candidate) =>
        candidate !== issue &&
        candidate.itemId === issue.itemId &&
        candidate.level === "validation" &&
        candidate.code === "federal_attention"
      );
    }
    return true;
  });
}


function statusFromIssues(issues: SimulationV2Issue[], fallback: SimulationV2Status = "calculated"): SimulationV2Status {
  if (issues.some((issue) => issue.level === "blocking")) return "blocked";
  if (issues.some((issue) => issue.code === "federal_unsupported")) return "unsupported";
  if (issues.some((issue) => issue.level === "validation")) return "requires_input";
  if (issues.some((issue) => issue.level === "warning")) return "alert";
  return fallback;
}

function preflightFederal(input: SimulationV2Input) {
  const vehicleQuotaTotal = resolveVehicleQuotaTotal(input.items);
  return input.items.map((item, index) => {
    const itemId = String(item.itemId || `ITEM-${index + 1}`).trim() || `ITEM-${index + 1}`;
    const baseFederal = resolveFederalTaxes({
      ncm: normalizeNcm(item.ncm),
      date: input.date,
      iiExCode: item.iiExCode,
      iiQuotaConfirmed: item.iiQuotaConfirmed,
      ipiExCode: item.ipiExCode,
      ipiBaseConfirmed: item.ipiBaseConfirmed,
      automotiveIpi: item.automotiveIpi,
      automotiveContribution: item.automotiveContribution,
      destination: item.destination,
      aeronauticalEligible: item.aeronauticalEligible,
    });
    const status = federalStatus(baseFederal);
    // Preserve the independent II determination without bypassing the IPI gate.
    const preferentialFederal = (status === "requires_input" || status === "unsupported") && baseFederal.ii.status === "resolved" && baseFederal.iiRate != null && isMercosurEuVehicleQuotaNcm(item.ncm)
      ? applyMercosurEuFederalPreference(input.date, item, baseFederal, vehicleQuotaTotal)
      : null;
    const federal = preferentialFederal ?? baseFederal;
    const issues: SimulationV2Issue[] = [];

    if (status === "unsupported") {
      issues.push({
        code: "federal_unsupported",
        level: "validation",
        scope: "item",
        itemId,
        message: `${itemId}: II ou IPI não foi localizado no catálogo federal oficial para esta NCM.`,
      });
    } else if (status === "requires_input") {
      issues.push({
        code: "federal_requires_input",
        level: "validation",
        scope: "item",
        itemId,
        message: `${itemId}: o tratamento federal depende de informação adicional antes do cálculo.`,
      });
    }

    const warningLevel: SimulationV2IssueLevel = status === "requires_input" || status === "unsupported" ? "validation" : "warning";
    for (const warning of [...new Set([...federal.warnings, ...(preferentialFederal?.mercosurEuPreference.warnings ?? [])])]) {
      issues.push({ code: "federal_attention", level: warningLevel, scope: "item", itemId, message: warning });
    }

    return { itemId, federal, status, issues };
  });
}

function baseOperation(input: SimulationV2Input) {
  return {
    scenarioName: String(input.scenarioName ?? "Simulação V2"),
    date: input.date,
    destinationUf: String(input.destinationUf ?? "SC").trim().toUpperCase(),
    exchange: Number(input.exchange),
    itemCount: input.items.length,
    freightUsd: Number(input.freight ?? 0),
    insuranceUsd: Number(input.insurance ?? 0),
    targetMarginPercent: normalizeMargin(input.targetMarginPercent, 0),
  };
}

function buildPartialIncompleteItems(
  input: SimulationV2Input,
  preflight: ReturnType<typeof preflightFederal>,
  defaultMargin: number,
) {
  const exchange = Number(input.exchange || 0);
  const totalWeight = input.items.reduce((sum, item) => sum + Math.max(0, Number(item.weightKg || 0)), 0);
  const merchandiseValues = input.items.map((item) => Math.max(0, Number(item.quantity || 0) * Number(item.fobUnit || 0) * exchange));
  const totalMerchandise = merchandiseValues.reduce((sum, value) => sum + value, 0);

  return preflight.map((entry, index) => {
    const source = input.items[index];
    const base = {
      itemId: entry.itemId,
      name: source?.name ?? entry.itemId,
      ncm: normalizeNcm(source?.ncm ?? ""),
      origin: source?.origin ?? "",
      status: entry.status,
      federal: entry.federal,
      calculation: null as any,
      commercial: null as any,
      creditAnalysis: null as any,
      issues: entry.issues,
      partial: false,
      partialNote: null as string | null,
    };

    if (!source || (entry.status !== "calculated" && entry.status !== "alert")) return base;

    const weightShare = totalWeight > 0 ? Math.max(0, Number(source.weightKg || 0)) / totalWeight : 0;
    const valueShare = totalMerchandise > 0 ? merchandiseValues[index] / totalMerchandise : 0;
    const margin = normalizeMargin(source.targetMarginPercent, defaultMargin);

    try {
      const core = calculateUnifiedImportSimulation({
        date: input.date,
        destinationUf: input.destinationUf,
        exchange: input.exchange,
        freight: Number(input.freight ?? 0) * weightShare,
        insurance: Number(input.insurance ?? 0) * valueShare,
        storage: Number(input.storage ?? 0) * valueShare,
        otherBrl: Number(input.otherBrl ?? 0) * valueShare,
        transportMode: input.transportMode,
        declarationType: input.declarationType,
        additions: 1,
        items: [{ ...source, itemId: entry.itemId }],
      }, { vehicleQuotaTotal: resolveVehicleQuotaTotal(input.items) });
      const row = core.items[0];
      const calculation = row?.calculation;
      const defense = row?.federal?.defenseCommercial;
      if (!row || !calculation || defense?.status === "requires_input") return base;

      const landedCostBrl = Number(calculation.landedCostIncludingDefense ?? 0);
      const quantity = Number(source.quantity ?? 0);
      const creditAnalysis = analyzeImportTaxCredits2026({
        date: input.date,
        regime: input.companyTaxRegime ?? "nao-informado",
        application: (source.destination ?? "commercial_resale") as GoodsApplication,
        icmsTaxpayer: input.icmsTaxpayer,
        ...(row.federal?.automotiveContributions ? { automotiveContribution: { additionalCofinsBrl: Number(calculation?.taxLines?.cofinsImport?.base ?? 0) * row.federal.automotiveContributions.additionalRate / 100, creditBeneficiary: source.automotiveContribution?.creditBeneficiary } } : {}),
        taxes: {
          icms: Number(calculation?.taxLines?.icms?.payable ?? calculation?.taxLines?.icms?.value ?? 0),
          ipi: Number(calculation?.taxLines?.ipi?.payable ?? calculation?.taxLines?.ipi?.value ?? 0),
          pisImport: Number(calculation?.taxLines?.pisImport?.payable ?? calculation?.taxLines?.pisImport?.value ?? 0),
          cofinsImport: Number(calculation?.taxLines?.cofinsImport?.payable ?? calculation?.taxLines?.cofinsImport?.value ?? 0),
        },
      });
      const economicCostBrl = creditAnalysis.totalRecoverableCredits == null
        ? landedCostBrl
        : Math.max(0, landedCostBrl - creditAnalysis.totalRecoverableCredits);
      const unitCost = quantity > 0 ? economicCostBrl / quantity : economicCostBrl;
      const targetUnit = unitCost / (1 - margin / 100);

      return {
        ...base,
        ...row,
        status: row.federal?.warnings?.length ? "alert" : "calculated",
        calculation,
        creditAnalysis,
        commercial: {
          targetMarginPercent: margin,
          breakEvenPricePerUnitBrl: unitCost,
          grossImportCostPerUnitBrl: quantity > 0 ? landedCostBrl / quantity : landedCostBrl,
          economicNetCostBrl: creditAnalysis.totalRecoverableCredits == null ? null : economicCostBrl,
          targetSalePricePerUnitBrl: targetUnit,
          targetRevenueBrl: targetUnit * quantity,
          estimatedProfitBrl: targetUnit * quantity - economicCostBrl,
          note: "Estimativa parcial do item. Custos compartilhados foram rateados apenas para referência enquanto outros itens permanecem pendentes.",
        },
        partial: true,
        partialNote: "Item calculado isoladamente como referência (uma declaração e uma adição de Siscomex); não some os parciais. O total consolidado permanece indisponível até resolver todos os itens.",
      };
    } catch {
      return base;
    }
  });
}

function responseWithoutCalculation(
  input: SimulationV2Input,
  preflight: ReturnType<typeof preflightFederal>,
  issues: SimulationV2Issue[],
  forcedStatus?: SimulationV2Status,
) {
  const allIssues = uniqueIssues(issues);
  const defaultMargin = normalizeMargin(input.targetMarginPercent, 0);
  const partialItems = buildPartialIncompleteItems(input, preflight, defaultMargin);
  const completedItems = partialItems.filter((item) => item.partial === true).length;
  return {
    contract: "importafacil-simulation-v2" as const,
    engine: "unified-multi-item-v1" as const,
    status: forcedStatus ?? statusFromIssues(allIssues),
    operation: baseOperation(input),
    summary: null,
    items: partialItems,
    completion: {
      totalItems: input.items.length,
      completedItems,
      pendingItems: Math.max(0, input.items.length - completedItems),
      consolidatedAvailable: false,
    },
    calculation: null,
    issues: allIssues,
    attentionPoints: [...new Set(userFacingIssues(allIssues).map((issue) => issue.message))],
  };
}

export function runImportSimulationV2(input: SimulationV2Input) {
  if (!input || !Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("A Simulation V2 precisa ter pelo menos um item.");
  }

  const defaultMargin = normalizeMargin(input.targetMarginPercent, 0);
  input.items.forEach((item) => normalizeMargin(item.targetMarginPercent, defaultMargin));

  // The current federal and credit engines are homologated for 2026 only.
  // Do not reuse their values after the CBS/IBS transition without a versioned rule set.
  const taxDateStatus = assessImportTaxDate(input.date);
  if (taxDateStatus !== "supported") {
    const issue: SimulationV2Issue = {
      code: taxDateStatus, level: "blocking", scope: "operation",
      message: importTaxDateMessage(taxDateStatus),
    };
    return responseWithoutCalculation(input, [], [issue], "blocked");
  }

  const declarationStatus = assessImportDeclaration(input.date,input.declarationType);
  if(declarationStatus !== "supported") {
    return responseWithoutCalculation(input, [], [{code:declarationStatus,level:"blocking",scope:"operation",message:importDeclarationMessage(declarationStatus)}], "blocked");
  }

  if(!supportsSiscomexFeeDate(input.date))return responseWithoutCalculation(input,[],[{code:"siscomex_period_requires_review",level:"blocking",scope:"operation",message:SISCOMEX_FEE_DATE_MESSAGE}],"blocked");
  if(!resolveImportAdditionCount(input.items.length,input.additions,input.additionsMode))return responseWithoutCalculation(input,[],[{code:"invalid_additions",level:"blocking",scope:"operation",message:ADDITIONS_MESSAGE}],"blocked");

  const preflight = preflightFederal(input);
  const preflightIssues = preflight.flatMap((entry) => entry.issues);
  const unresolved = preflight.filter((entry) => entry.status === "requires_input" || entry.status === "unsupported");
  if (unresolved.length) {
    const forcedStatus: SimulationV2Status = unresolved.some((entry) => entry.status === "unsupported") ? "unsupported" : "requires_input";
    return responseWithoutCalculation(input, preflight, preflightIssues, forcedStatus);
  }

  const coreInput: UnifiedImportSimulationInput = {
    date: input.date,
    destinationUf: input.destinationUf,
    exchange: input.exchange,
    freight: input.freight,
    insurance: input.insurance,
    storage: input.storage,
    otherBrl: input.otherBrl,
    storageAllocation: input.storageAllocation,
    otherAllocation: input.otherAllocation,
    transportMode: input.transportMode,
    declarationType: input.declarationType,
    additions: input.additions,
    additionsMode: input.additionsMode,
    expenses: input.expenses,
    items: input.items.map(({ targetMarginPercent: _margin, ...item }) => item),
  };

  let core: ReturnType<typeof calculateUnifiedImportSimulation>;
  try {
    core = calculateUnifiedImportSimulation(coreInput);
  } catch (error) {
    const message = error instanceof Error ? error.message : "A operação não pôde ser calculada.";
    const itemId = message.match(/^([^:]+):/)?.[1];
    const jurisdictionUnsupported = /UF .*não homologada|motor estadual automático está homologado somente para SC/i.test(message);
    const stateScopeUnsupported = /homologada apenas para a regra geral de ICMS|benefícios e regimes especiais permanecem fora do escopo/i.test(message);
    const blocked = jurisdictionUnsupported || stateScopeUnsupported || /bloquead|não passou na validação jurídica/i.test(message);
    const validation = /requer validação|condicional/i.test(message);
    if (blocked || validation) {
      const issue: SimulationV2Issue = {
        code: jurisdictionUnsupported
          ? "state_jurisdiction_unsupported"
          : stateScopeUnsupported
            ? "state_scope_unsupported"
            : blocked
              ? "state_rule_blocked"
              : "state_rule_requires_input",
        level: blocked ? "blocking" : "validation",
        scope: itemId ? "item" : "operation",
        itemId,
        message,
      };
      return responseWithoutCalculation(input, preflight, [...preflightIssues, issue], blocked ? "blocked" : "requires_input");
    }
    throw error;
  }

  const issues: SimulationV2Issue[] = [...preflightIssues];
  const resultItems = core.items.map((row, index) => {
    const source = input.items[index];
    const itemIssues: SimulationV2Issue[] = [];
    const defense = row.federal?.defenseCommercial;
    const sc = row.sc;
    const calculation = row.calculation;

    if (defense?.status === "requires_input") {
      for (const warning of defense.warnings ?? []) {
        itemIssues.push({ code: "defense_commercial_requires_input", level: "validation", scope: "item", itemId: row.itemId, message: warning });
      }
    } else if (defense?.status === "identified") {
      for (const warning of defense.warnings ?? []) {
        itemIssues.push({ code: "defense_commercial_identified", level: "warning", scope: "item", itemId: row.itemId, message: warning });
      }
    }

    if (sc?.decision === "conditional" || sc?.benefitDecision === "conditional" || (sc?.blockingIssues?.length ?? 0) > 0) {
      const messages = [
        ...(sc?.blockingIssues ?? []),
        ...(sc?.decision === "conditional" ? sc.decisionReasons ?? [] : []),
        ...(sc?.benefitDecision === "conditional" ? sc.benefitReasons ?? [] : []),
      ];
      for (const message of messages) {
        itemIssues.push({ code: "state_rule_requires_input", level: "validation", scope: "item", itemId: row.itemId, message });
      }
    }

    for (const warning of row.federal?.warnings ?? []) {
      itemIssues.push({ code: "federal_attention", level: "warning", scope: "item", itemId: row.itemId, message: warning });
    }
    for (const warning of calculation?.warnings ?? []) {
      itemIssues.push({ code: "calculation_attention", level: "warning", scope: "item", itemId: row.itemId, message: warning });
    }

    const normalizedItemIssues = uniqueIssues(itemIssues);
    issues.push(...normalizedItemIssues);

    const landedCostBrl = Number(calculation?.landedCostIncludingDefense ?? 0);
    const quantity = Number(row.quantity ?? source?.quantity ?? 0);
    const creditAnalysis = analyzeImportTaxCredits2026({
      date: input.date,
      regime: input.companyTaxRegime ?? "nao-informado",
      application: (source?.destination ?? "commercial_resale") as GoodsApplication,
      icmsTaxpayer: input.icmsTaxpayer,
      ...(row.federal?.automotiveContributions ? { automotiveContribution: { additionalCofinsBrl: Number(calculation?.taxLines?.cofinsImport?.base ?? 0) * row.federal.automotiveContributions.additionalRate / 100, creditBeneficiary: source?.automotiveContribution?.creditBeneficiary } } : {}),
      taxes: {
        icms: Number(calculation?.taxLines?.icms?.payable ?? calculation?.taxLines?.icms?.value ?? 0),
        ipi: Number(calculation?.taxLines?.ipi?.payable ?? calculation?.taxLines?.ipi?.value ?? 0),
        pisImport: Number(calculation?.taxLines?.pisImport?.payable ?? calculation?.taxLines?.pisImport?.value ?? 0),
        cofinsImport: Number(calculation?.taxLines?.cofinsImport?.payable ?? calculation?.taxLines?.cofinsImport?.value ?? 0),
      },
    });
    const economicCostBrl = creditAnalysis.totalRecoverableCredits == null
      ? landedCostBrl
      : Math.max(0, landedCostBrl - creditAnalysis.totalRecoverableCredits);
    const economicCostPerUnitBrl = quantity > 0 ? economicCostBrl / quantity : economicCostBrl;
    const margin = normalizeMargin(source?.targetMarginPercent, defaultMargin);
    const targetSalePricePerUnitBrl = economicCostPerUnitBrl / (1 - margin / 100);
    const targetRevenueBrl = targetSalePricePerUnitBrl * quantity;
    const estimatedProfitBrl = targetRevenueBrl - economicCostBrl;

    return {
      ...row,
      status: statusFromIssues(normalizedItemIssues),
      creditAnalysis,
      commercial: {
        targetMarginPercent: margin,
        breakEvenPricePerUnitBrl: economicCostPerUnitBrl,
        grossImportCostPerUnitBrl: quantity > 0 ? landedCostBrl / quantity : landedCostBrl,
        economicNetCostBrl: creditAnalysis.totalRecoverableCredits == null ? null : economicCostBrl,
        targetSalePricePerUnitBrl,
        targetRevenueBrl,
        estimatedProfitBrl,
        note: creditAnalysis.totalRecoverableCredits == null
          ? "Preço de equilíbrio provisório calculado sobre o desembolso bruto porque os créditos tributários ainda exigem validação."
          : "Preço de equilíbrio calculado sobre o custo econômico líquido estimado, após créditos recuperáveis da importação e antes dos tributos e efeitos da venda.",
      },
      issues: normalizedItemIssues,
    };
  });

  if (core.calculation?.status === "conditional") {
    const warnings = core.calculation.warnings ?? [];
    if (!warnings.length) {
      issues.push({
        code: "operation_requires_input",
        level: "validation",
        scope: "operation",
        message: "A operação possui condição tributária pendente e requer validação antes de ser tratada como cálculo final.",
      });
    } else {
      for (const warning of warnings) {
        issues.push({ code: "operation_requires_input", level: "validation", scope: "operation", message: warning });
      }
    }
  } else if (core.calculation?.status === "blocked") {
    issues.push({ code: "operation_blocked", level: "blocking", scope: "operation", message: "O motor de custo marcou a operação como bloqueada." });
  }

  const normalizedIssues = uniqueIssues(issues);
  const targetRevenueBrl = resultItems.reduce((sum, item) => sum + item.commercial.targetRevenueBrl, 0);
  const landedCostBrl = Number(core.calculation?.totalLandedCostIncludingDefense ?? 0);
  // Consolidate the same cost basis used to form each target selling price.
  // Items with unresolved credits continue to use their provisional gross cost.
  const estimatedProfitBrl = resultItems.reduce((sum, item) => sum + item.commercial.estimatedProfitBrl, 0);
  const totalMerchandiseBrl = core.items.reduce((sum, item) => sum + Number(item.merchandiseValueBrl ?? 0), 0);
  const freightBrl = Number(core.operation?.freightUsd ?? input.freight ?? 0) * Number(core.operation?.exchange ?? input.exchange ?? 0);
  const insuranceBrl = Number(core.operation?.insuranceUsd ?? input.insurance ?? 0) * Number(core.operation?.exchange ?? input.exchange ?? 0);
  const afrmmBrl = Number(core.operation?.importCharges?.afrmmBrl ?? 0);
  const siscomexBrl = Number(core.operation?.importCharges?.siscomexBrl ?? 0);
  const storageBrl = Number(input.storage ?? 0);
  const otherExpensesBrl = Number(input.otherBrl ?? 0);
  const taxTotals = resultItems.reduce((acc, item) => {
    const lines = item.calculation?.taxLines;
    acc.iiBrl += Number(lines?.ii?.payable ?? lines?.ii?.value ?? 0);
    acc.ipiBrl += Number(lines?.ipi?.payable ?? lines?.ipi?.value ?? 0);
    acc.pisImportBrl += Number(lines?.pisImport?.payable ?? lines?.pisImport?.value ?? 0);
    acc.cofinsImportBrl += Number(lines?.cofinsImport?.payable ?? lines?.cofinsImport?.value ?? 0);
    acc.icmsImportBrl += Number(lines?.icms?.payable ?? lines?.icms?.value ?? 0);
    return acc;
  }, { iiBrl: 0, ipiBrl: 0, pisImportBrl: 0, cofinsImportBrl: 0, icmsImportBrl: 0 });
  const creditTotals = resultItems.reduce((acc, item) => {
    const credit = item.creditAnalysis;
    acc.icmsCreditBrl += Number(credit?.icmsCredit ?? 0);
    acc.ipiCreditBrl += Number(credit?.ipiCredit ?? 0);
    acc.pisImportCreditBrl += Number(credit?.pisImportCredit ?? 0);
    acc.cofinsImportCreditBrl += Number(credit?.cofinsImportCredit ?? 0);
    if (credit?.totalRecoverableCredits == null) acc.complete = false;
    return acc;
  }, { icmsCreditBrl: 0, ipiCreditBrl: 0, pisImportCreditBrl: 0, cofinsImportCreditBrl: 0, complete: true });
  const totalRecoverableCreditsBrl = creditTotals.complete
    ? creditTotals.icmsCreditBrl + creditTotals.ipiCreditBrl + creditTotals.pisImportCreditBrl + creditTotals.cofinsImportCreditBrl
    : null;
  const economicNetCostBrl = totalRecoverableCreditsBrl == null ? null : Math.max(0, landedCostBrl - totalRecoverableCreditsBrl);

  return {
    contract: "importafacil-simulation-v2" as const,
    engine: core.engine,
    federalEngine: core.federalEngine,
    jurisdiction: core.jurisdiction,
    status: statusFromIssues(normalizedIssues, core.calculation?.status === "blocked" ? "blocked" : "calculated"),
    operation: {
      ...core.operation,
      scenarioName: String(input.scenarioName ?? "Simulação V2"),
      targetMarginPercent: defaultMargin,
      companyTaxRegime: input.companyTaxRegime ?? "nao-informado",
      icmsTaxpayer: input.icmsTaxpayer,
    },
    summary: {
      merchandiseBrl: totalMerchandiseBrl,
      customsValueBrl: Number(core.calculation?.totalCustomsValue ?? 0),
      importTaxesBrl: Number(core.calculation?.totalBenefitTaxes ?? 0),
      defenseCommercialBrl: Number(core.calculation?.defenseCommercialBrl ?? 0),
      icmsImportSavingsBrl: Number(core.calculation?.totalImportICMSSavings ?? 0),
      landedCostBrl,
      grossDisbursementBrl: landedCostBrl,
      capitalRequiredBrl: landedCostBrl,
      freightBrl,
      insuranceBrl,
      afrmmBrl,
      siscomexBrl,
      customsChargesBrl: afrmmBrl + siscomexBrl,
      storageBrl,
      otherExpensesBrl,
      logisticsAndExpensesBrl: freightBrl + insuranceBrl + storageBrl + otherExpensesBrl,
      iiBrl: taxTotals.iiBrl,
      ipiBrl: taxTotals.ipiBrl,
      pisImportBrl: taxTotals.pisImportBrl,
      cofinsImportBrl: taxTotals.cofinsImportBrl,
      icmsImportBrl: taxTotals.icmsImportBrl,
      economicNetCostBrl,
      recoverableTaxCreditsBrl: totalRecoverableCreditsBrl,
      icmsCreditBrl: creditTotals.icmsCreditBrl,
      ipiCreditBrl: creditTotals.ipiCreditBrl,
      pisImportCreditBrl: creditTotals.pisImportCreditBrl,
      cofinsImportCreditBrl: creditTotals.cofinsImportCreditBrl,
      economicCostStatus: economicNetCostBrl == null ? "requires_tax_profile_validation" as const : "calculated" as const,
      targetRevenueBrl,
      estimatedProfitBrl,
    },
    items: resultItems,
    completion: {
      totalItems: resultItems.length,
      completedItems: resultItems.filter((item) => item.status === "calculated" || item.status === "alert").length,
      pendingItems: resultItems.filter((item) => item.status === "requires_input" || item.status === "blocked" || item.status === "unsupported").length,
      consolidatedAvailable: true,
    },
    calculation: core.calculation,
    issues: normalizedIssues,
    attentionPoints: [...new Set([...userFacingIssues(normalizedIssues).map((issue) => issue.message),...core.warnings.filter(w=>w.startsWith("Taxa Siscomex estimada"))])],
  };
}


