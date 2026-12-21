export type MercosurEuPreferenceInput = {
  date: string;
  ncm: string;
  originCountry: string;
  standardIiRate: number;
  preferenceRequested?: boolean;
  originProofConfirmed?: boolean;
  preferentialIiRate?: number;
  quotaRequired?: boolean;
  quotaAvailable?: boolean;
  vehicleQuotaAuthorized?: boolean;
  quantity?: number;
  vehicleQuotaTotal?: number;
  standardIiTreatment?: string;
};

export type MercosurEuPreferenceResolution = {
  potential: boolean;
  eligibleForCalculation: boolean;
  effectiveIiRate: number;
  appliedPreference: boolean;
  source: string;
  warnings: string[];
  vehicle15V?: { baseOfferRate: number; selectedBaseRate: number | null; discountPercent: 50; sharedQuotaUnits: number; validFrom: string; validUntil: string; sourceUrl: string; legalBasis: string };
};

// 13 NCM 2022 lines: Portaria SECEX 491/2026 (art. 2, Annex II).
// Offer rates: Appendix 2-A-2 (NCM 2012: 87019090 for the five other-tractor lines;
// 35% for the eight passenger/cargo vehicle lines). Annex 2-A section A 6(h)
// correlates NCM 2022. The Brazilian allocation is shared, not per NCM.
const VEHICLE_15V_BASE_RATES: Readonly<Record<string, number>> = Object.freeze({
  "87019100": 14, "87019200": 14, "87019300": 14, "87019490": 14, "87019590": 14,
  "87032210": 35, "87032310": 35, "87032410": 35, "87032490": 35,
  "87033310": 35, "87033390": 35, "87042190": 35, "87043190": 35,
});
export const MERCOSUR_EU_VEHICLE_QUOTA_2026 = 21333;
export const MERCOSUR_EU_VEHICLE_QUOTA_SOURCE = "https://www.gov.br/siscomex/pt-br/legislacao/portaria-no-491-de-2026-alterada-pela-portaria-no-494-de-2026.pdf";
const VEHICLE_15V_LEGAL_BASIS = "Decreto 12.953/2026, Anexo 2-A, seção A, item 6(h); Portaria SECEX 491/2026, art. 2 e Anexo II, alterada pela 494/2026; Notícia Siscomex Importação 078/2026";
const ncmDigits = (value: string) => String(value ?? "").replace(/\D/g, "");
export function isMercosurEuVehicleQuotaNcm(ncm: string) {
  return Object.prototype.hasOwnProperty.call(VEHICLE_15V_BASE_RATES, ncmDigits(ncm));
}
export function isMercosurEuVehicleScope(ncm: string) {
  return /^870[1-4]\d{4}$/.test(ncmDigits(ncm));
}

const EU_COUNTRIES = [
  "alemanha","austria","belgica","bulgaria","croacia","chipre","tchequia","republica tcheca","dinamarca",
  "estonia","finlandia","franca","grecia","hungria","irlanda","italia","letonia","lituania","luxemburgo",
  "malta","paises baixos","holanda","polonia","portugal","romenia","eslovaquia","eslovenia","espanha","suecia"
];

function normalize(value: string) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function isEuropeanUnionOrigin(originCountry: string) {
  return EU_COUNTRIES.includes(normalize(originCountry));
}

export function resolveMercosurEuImportPreference(input: MercosurEuPreferenceInput): MercosurEuPreferenceResolution {
  const standardIiRate = Number(input.standardIiRate);
  const source = "Acordo Provisório Mercosul-União Europeia — Decreto 12.953/2026 / Siscomex";
  const warnings: string[] = [];
  const potential = input.date >= "2026-05-01" && isEuropeanUnionOrigin(input.originCountry);
  const vehicleBase = VEHICLE_15V_BASE_RATES[ncmDigits(input.ncm)];
  const vehicle15V = vehicleBase === undefined ? undefined : {
    baseOfferRate: vehicleBase,
    selectedBaseRate: ["TEC", "BRAZIL_APPLIED"].includes(input.standardIiTreatment ?? "") && Number.isFinite(standardIiRate) && standardIiRate >= 0 && standardIiRate <= 100
      ? Math.min(vehicleBase, standardIiRate) : null,
    discountPercent: 50 as const,
    sharedQuotaUnits: MERCOSUR_EU_VEHICLE_QUOTA_2026,
    validFrom: "2026-05-01",
    validUntil: "2026-12-31",
    sourceUrl: MERCOSUR_EU_VEHICLE_QUOTA_SOURCE,
    legalBasis: VEHICLE_15V_LEGAL_BASIS,
  };
  const fallback = (): MercosurEuPreferenceResolution => ({
    potential, eligibleForCalculation: false, effectiveIiRate: standardIiRate,
    appliedPreference: false, source: vehicle15V ? VEHICLE_15V_LEGAL_BASIS : source,
    warnings, ...(potential && vehicle15V ? { vehicle15V } : {}),
  });

  if (!potential) {
    return { potential: false, eligibleForCalculation: false, effectiveIiRate: standardIiRate, appliedPreference: false, source, warnings };
  }

  if (input.preferenceRequested !== true) {
    warnings.push("Origem na União Europeia detectada. A TEC/II normal foi mantida porque a preferência Mercosul-UE não foi confirmada para esta operação.");
    return fallback();
  }

  if (input.originProofConfirmed !== true) {
    warnings.push("A preferência Mercosul-UE foi indicada, mas a prova de origem preferencial não foi confirmada. A TEC/II normal foi mantida.");
    return fallback();
  }

  // Vehicle preference is never determined by a manual rate or a generic quota checkbox.
  if (vehicle15V) {
    if (input.date > vehicle15V.validUntil) {
      warnings.push("Cota 15V: a vigência homologada termina em 31/12/2026. O II normal foi mantido.");
      return fallback();
    }
    if (vehicle15V.selectedBaseRate === null) {
      warnings.push("Cota 15V: não foi possível identificar a tarifa NMF de referência sem tratamento especial concorrente. O II resolvido sem a preferência foi mantido.");
      return fallback();
    }
    if (input.vehicleQuotaAuthorized !== true || input.quotaRequired === false || input.quotaAvailable === false) {
      warnings.push("Categoria 15V: o desconto de 50% exige licença de importação (LPCO/LI) válida, com cota autorizada para todas as unidades do item. A disponibilidade genérica ou a alíquota manual não comprovam autorização; o II normal foi mantido.");
      return fallback();
    }
    const quantity = input.quantity;
    const operationTotal = input.vehicleQuotaTotal ?? quantity;
    if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0 ||
        typeof operationTotal !== "number" || !Number.isSafeInteger(operationTotal) || operationTotal < quantity ||
        operationTotal > MERCOSUR_EU_VEHICLE_QUOTA_2026) {
      warnings.push("Categoria 15V: as quantidades autorizadas devem ser unidades inteiras positivas e respeitar o teto global compartilhado de 21.333 unidades em 2026. O II normal foi mantido.");
      return fallback();
    }
    // Siscomex 078/2026: choose lower base, then reduce and truncate to one decimal.
    const effectiveIiRate = Math.floor((vehicle15V.selectedBaseRate * 0.5 + 1e-10) * 10) / 10;
    warnings.push("Categoria 15V: redução de 50% calculada sobre a menor alíquota entre oferta e NMF, com truncamento na primeira casa decimal. Origem e autorização foram declaradas pelo usuário; não há verificação de saldo/licença em tempo real.");
    return { potential, eligibleForCalculation: true, effectiveIiRate, appliedPreference: effectiveIiRate < standardIiRate, source: VEHICLE_15V_LEGAL_BASIS, warnings, vehicle15V };
  }
  if (isMercosurEuVehicleScope(input.ncm)) {
    warnings.push("Preferência automotiva específica fora da lista 15V homologada para 2026 (inclusive elétricos, híbridos e demais cronogramas). Nenhuma redução manual foi aplicada; valide a regra oficial específica. O II normal foi mantido.");
    return fallback();
  }

  if (input.quotaRequired !== true && input.quotaRequired !== false) {
    warnings.push("Não foi confirmado se a preferência Mercosul-UE depende de cota. A TEC/II normal foi mantida.");
    return fallback();
  }

  if (input.quotaRequired === true && input.quotaAvailable !== true) {
    warnings.push("A preferência Mercosul-UE depende de cota, mas a disponibilidade não foi confirmada. A TEC/II normal foi mantida.");
    return fallback();
  }

  const preferential = input.preferentialIiRate;
  if (typeof preferential !== "number" || !Number.isFinite(preferential) || preferential < 0 || preferential > 100) {
    warnings.push("A preferência Mercosul-UE foi confirmada, mas falta a alíquota preferencial final aplicável à NCM/data. A TEC/II normal foi mantida.");
    return fallback();
  }

  const effectiveIiRate = Math.min(standardIiRate, preferential);
  if (effectiveIiRate === standardIiRate) {
    warnings.push("A alíquota preferencial informada não é inferior à TEC vigente; foi mantida a menor alíquota aplicável.");
  }

  return {
    potential: true,
    eligibleForCalculation: true,
    effectiveIiRate,
    appliedPreference: effectiveIiRate < standardIiRate,
    source,
    warnings,
  };
}
