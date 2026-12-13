/** Mapping published in the RFB DUIMP manual (table version 19/08/2026).
 * A mapping is NOT proof of eligibility, NCM coverage or payable tax.
 * A legal foundation can correspond to multiple classification codes.
 */
export const RTC_DUIMP_SOURCE = "https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/despacho-de-importacao/sistemas/duimp/rtc/reforma-tributaria-do-consumo";
export const RTC_DUIMP_MAPPING_VERSION = "2026-08-19";
const pairs = [
 ["2001","000001"],["1071","410037"],["1101","410037"],["1077","410037"],["1001","410008"],["1002","410008"],
 ["2410","410001"],["2411","410003"],["2430","410009"],["2412","410999"],["2550","550020"],["2551","550018"],
 ["0908","550009"],["2552","550019"],["1069","550008"],["2554","550022"],["2555","550016"],["2556","550017"],
 ["2556","550024"],["2556","550025"],["1051","550004"],["1057","550004"],["1031","550006"],["1066","550006"],
 ["1067","550013"],["1070","550010"]
] as const;
export function lookupRTCClassification(foundation: unknown) {
  if (typeof foundation !== "string" || !/^\d{4}$/.test(foundation)) return {status:"invalid" as const, candidates:[]};
  const candidates = pairs.filter(([code])=>code===foundation).map(([,classification])=>classification);
  return {status:!candidates.length?"not_found" as const:candidates.length>1?"ambiguous" as const:"mapped" as const,candidates,
    source:RTC_DUIMP_SOURCE,version:RTC_DUIMP_MAPPING_VERSION};
}
export function resolveRTCStandardEvidence(input:{foundation:string; eligibilityConfirmed:boolean; conflictingTreatments:boolean; ncm:string}) {
  const mapping=lookupRTCClassification(input.foundation);
  if (!/^\d{8}$/.test(input.ncm) || input.eligibilityConfirmed!==true || input.conflictingTreatments!==false ||
      mapping.status!=="mapped" || mapping.candidates[0]!=="000001") {
    return {status:"requires_validation" as const,mapping};
  }
  return {status:"standard_component_confirmed" as const,mapping,ncm:input.ncm};
}
