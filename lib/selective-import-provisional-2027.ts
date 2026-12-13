/** MP 1399/2026 art. 8 and 19. Provisional snapshot 13 Dec 2026.
 * PL 6155/2026 was sent for presidential sanction on 11 Dec.
 * This is a conditional scenario, not an official IS payable determination.
 * Excludes reference-price, specific-rate, suspension and mixed regimes.
 */
export const SELECTIVE_TAX_PROVISIONAL_2027 = Object.freeze({
  effectsFrom:"2027-02-02", reviewedAt:"2026-12-13",
  status:"provisional_pending_sanction",
  source:"https://legis.senado.gov.br/norma/44331919/publicacao/44333087",
  successor:"https://www25.senado.leg.br/pt_BR/web/atividade/materias/-/materia/176914",
  adjustmentFactorsHundredths:{vehicle_vessel_aircraft:117,beverage:145,other:100}
});
type SelectiveInput={
 date:string; category:keyof typeof SELECTIVE_TAX_PROVISIONAL_2027.adjustmentFactorsHundredths;
 customsValueCents:number; iiCents:number;
 // Rate after conversion under art. 3, expressed in millionths of one
 // (e.g. 100000 = 10%). Never derive from an unverified IPI rate.
 convertedDomesticRatePpm:number;
 evidence:{scopeConfirmed:boolean; adValoremOnly:boolean; customsPlusIIConfirmed:boolean; unreducedFactorConfirmed:boolean; noOtherTreatmentConfirmed:boolean; legalBasis:string};
};
const valid=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
export function estimateProvisionalSelectiveImport2027(input:SelectiveInput){
 const d=input.date;
 if(typeof d!=="string"||!/^2027-\d{2}-\d{2}$/.test(d))return {status:"blocked" as const,reason:"unsupported_date"};
 const parsed=new Date(d+"T00:00:00Z");
 if(!Number.isFinite(parsed.valueOf())||parsed.toISOString().slice(0,10)!==d)return {status:"blocked" as const,reason:"unsupported_date"};
 if(d<SELECTIVE_TAX_PROVISIONAL_2027.effectsFrom)return {status:"blocked" as const,reason:"before_provisional_effects"};
 const e=input.evidence,factors=SELECTIVE_TAX_PROVISIONAL_2027.adjustmentFactorsHundredths;
 if(!e||e.scopeConfirmed!==true||e.adValoremOnly!==true||e.customsPlusIIConfirmed!==true||
    e.unreducedFactorConfirmed!==true||e.noOtherTreatmentConfirmed!==true||typeof e.legalBasis!=="string"||!e.legalBasis.trim()||
    !Object.hasOwn(factors,input.category))return {status:"blocked" as const,reason:"unresolved_treatment"};
 if(!valid(input.customsValueCents)||!valid(input.iiCents)||!valid(input.convertedDomesticRatePpm))return {status:"blocked" as const,reason:"invalid_input"};
 const base=BigInt(input.customsValueCents)+BigInt(input.iiCents),factor=factors[input.category];
 const rateNumerator=BigInt(input.convertedDomesticRatePpm)*BigInt(factor);
 const tax=(base*rateNumerator+BigInt(50000000))/BigInt(100000000);
 if(base>BigInt(Number.MAX_SAFE_INTEGER)||tax>BigInt(Number.MAX_SAFE_INTEGER))return {status:"blocked" as const,reason:"overflow"};
 return {status:"provisional_estimate" as const,baseCents:Number(base),taxCents:Number(tax),factor:factor/100,
    adjustedRatePercent:input.convertedDomesticRatePpm*factor/1000000,
    legalBasis:[e.legalBasis,"MP 1399/2026 arts. 3, 8 e 19; sujeita a revisão legislativa"],snapshot:SELECTIVE_TAX_PROVISIONAL_2027};
}
