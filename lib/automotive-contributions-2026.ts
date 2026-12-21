import { isAutomotiveIpiNcm, isAutomotiveIpiDate } from "./automotive-ipi-2026.ts";

export type AutomotiveContributionContext = {
  additionalCofins?: "applies" | "not_applies";
  cargoEligible?: boolean;
  reductionTreatment?: "statutory" | "lc224";
  creditBeneficiary?: "own_importer" | "account_order_beneficiary" | "not_entitled";
};
export const AUTOMOTIVE_CONTRIBUTION_SOURCE = "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865compilado.htm";
export const AUTOMOTIVE_TRACTORS = ["87019100","87019200","87019300","87019490","87019590"] as const;
const normalize = (ncm: string) => ncm.replace(/\D/g,"");
export function isReviewedTractor(ncm: string) { return (AUTOMOTIVE_TRACTORS as readonly string[]).includes(normalize(ncm)); }
export function isReviewedCargoVehicle(ncm: string) { return ["87042190","87043190"].includes(normalize(ncm)); }
export function isReviewedAutomotiveContribution(ncm: string) { return isAutomotiveIpiNcm(ncm) || isReviewedTractor(ncm); }
export type AutomotiveContributionResolution = {
  status: "resolved" | "requires_input";
  pisRate: number;
  cofinsRate: number;
  additionalRate: number;
  baseReductionPercent: number | null;
  statutoryReductionPercent: number;
  warnings: string[];
  legalBasis: string;
  sourceUrl: string;
};
/** Narrow 2026 scope: five tractors and eight vehicles of cota 15V.
 * No automatic extrapolation of the old tractor NCM surcharge or LC 224 scope.
 * Post-April base treatment is a fiscal confirmation against official TTCE.
 */
export function resolveAutomotiveContributions2026(ncm: string,date: string,destination?: string,context?: AutomotiveContributionContext): AutomotiveContributionResolution | undefined {
  if (!isReviewedAutomotiveContribution(ncm)) return;
  const tractor = isReviewedTractor(ncm);
  const cargo = isReviewedCargoVehicle(ncm);
  const issues: string[] = [];
  const notes: string[] = [];
  let additionalRate = 0;
  let statutoryReductionPercent = 0;
  let baseReductionPercent: number | null = 0;
  if (!isAutomotiveIpiDate(date)) issues.push("Contribuições automotivas: escopo validado somente para 2026.");
  if (tractor) {
    if (context?.additionalCofins === "applies") additionalRate = .6;
    else if (context?.additionalCofins !== "not_applies") issues.push("Trator: confirme no tratamento tributário oficial a incidência ou não do adicional de 0,60 p.p. da Cofins-Importação (art. 8º, §§ 21 e 21-A).");
    if (context?.additionalCofins === "applies" || context?.additionalCofins === "not_applies") notes.push("Adicional Cofins do trator confirmado pelo usuário conforme tratamento tributário oficial: "+(additionalRate ? "0,60 p.p" : "não incidente")+".");
  }
  if (tractor || cargo) {
    if (!["commercial_resale","industrialization","use_consumption"].includes(destination ?? "")) issues.push("Informe a destinação da mercadoria para definir a redução da base de PIS/Cofins.");
    if (destination === "commercial_resale") {
      if (tractor) statutoryReductionPercent = 48.1;
      if (cargo) {
        if (context?.cargoEligible === true) {
          statutoryReductionPercent = 30.2;
          notes.push("Caminhão: enquadramento de carga útil e especificações da RFB confirmado pelo usuário.");
        } else if (context?.cargoEligible !== false) issues.push("Caminhão para revenda: confirme se atende às especificações da RFB (chassi com carga útil ≥ 1.800 kg ou monobloco ≥ 1.500 kg).");
      }
    }
    if (statutoryReductionPercent > 0) {
      if (date < "2026-04-01") baseReductionPercent = statutoryReductionPercent;
      else if (context?.reductionTreatment === "statutory") {
        baseReductionPercent = statutoryReductionPercent;
        notes.push("Percentual legal integral após 01/04/2026 confirmado pelo usuário no TTCE; incidência do corte da LC 224/2025 não presumida.");
      } else if (context?.reductionTreatment === "lc224") {
        baseReductionPercent = Number((statutoryReductionPercent * .9).toFixed(2));
        notes.push("Redução de base com corte linear de 10% do benefício (LC 224/2025, art. 4º, § 4º, III); enquadramento confirmado pelo usuário no TTCE.");
      } else {
        baseReductionPercent = null;
        issues.push("Confirme no TTCE a redução de base aplicável após 01/04/2026: percentual integral ou com redução linear do benefício pela LC 224/2025.");
      }
    }
  }
  const rate = Number((12.57+additionalRate).toFixed(2));
  if (!issues.length) notes.push("Alíquotas nominais: PIS 2,62%; Cofins "+rate.toFixed(2).replace(".",",")+"%; redução da base: "+Number(baseReductionPercent).toLocaleString("pt-BR")+"%; adicional de Cofins não gera crédito.");
  return {status:issues.length?"requires_input":"resolved",pisRate:2.62,cofinsRate:rate,additionalRate,baseReductionPercent:issues.length?null:baseReductionPercent,statutoryReductionPercent,warnings:[...issues,...notes],legalBasis:"Lei nº 10.865/2004, arts. 7º, § 3º, 8º, §§ 3º, 21 e 21-A, 15, 17 e 18; LC nº 224/2025, art. 4º (quando aplicável)",sourceUrl:AUTOMOTIVE_CONTRIBUTION_SOURCE};
}
