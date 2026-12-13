/** Regulatory foundation for 2027; not an integrated import cost calculation.
 * Decreto 12.955/2026 art. 80 §3 and Resolução CGIBS 6/2026 art. 80 §3.
 * All amounts in BRL cents, all net weights in integer grams.
 * Only allocate a shared component when it cannot be identified by item;
 * the caller must not include an already individualized amount in the pool.
 */
import { calculateConsumptionImport2027, type ImportBase2027 } from "./import-consumption-tax-2027.ts";

export const RTC_ALLOCATION_LEGAL_SOURCES = [
  "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm",
  "https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/despacho-de-importacao/sistemas/duimp/rtc/reforma-tributaria-do-consumo",
] as const;

const keys = ["ii","selectiveTax","siscomex","afrmm","cideFuel","antidumping","countervailing","safeguard","otherQualifyingLevies"] as const;
export type SharedRTCComponent = typeof keys[number];
type ComponentAllocation = { kind: "individualized"; byItemCents: Record<string,number> } | { kind: "shared"; totalCents: number };
export type RTCAllocationInput = {
  items: { itemId: string; customsValueCents: number; netWeightGrams: number }[];
  components: Record<SharedRTCComponent,ComponentAllocation>;
};
const valid = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
function exactAllocate(total: number, weights: number[]) {
  if (!valid(total) || weights.some(weight => !valid(weight))) throw new Error("Valor ou peso inválido.");
  if (total === 0) return weights.map(() => 0);
  const denominator = weights.reduce((sum, weight)=>sum+BigInt(weight),BigInt(0));
  if (denominator===BigInt(0)) throw new Error("Base de rateio nula para valor positivo.");
  const numerators = weights.map(weight=>BigInt(total)*BigInt(weight));
  const amounts = numerators.map(n=>Number(n/denominator));
  const remaining = total-amounts.reduce((sum,amount)=>sum+amount,0);
  const order = numerators.map((n,index)=>({index,remainder:n%denominator})).sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
  for(let i=0;i<remaining;i++) amounts[order[i].index]++;
  return amounts;
}
export function allocateRTCImportComponents(input: RTCAllocationInput) {
  if (!Array.isArray(input?.items) || !input.items.length) throw new Error("Informe os itens da declaração.");
  const ids = input.items.map(item=>item.itemId);
  if (ids.some(id=>typeof id!=="string" || !id.trim()) || new Set(ids).size!==ids.length) throw new Error("Identificador de item inválido ou duplicado.");
  if (input.items.some(item=>!valid(item.customsValueCents)||!valid(item.netWeightGrams))) throw new Error("Valor aduaneiro ou peso inválido.");
  const bases = input.items.map(item=>({customsValue:item.customsValueCents} as ImportBase2027));
  for (const key of keys) {
    const component = input.components?.[key];
    if (!component) throw new Error("Componente sem confirmação: "+key);
    let amounts: number[];
    if (component.kind === "individualized") {
      if (!component.byItemCents || Object.keys(component.byItemCents).length!==ids.length || ids.some(id=>!Object.hasOwn(component.byItemCents,id))) throw new Error("Individualização incompleta: "+key);
      amounts=ids.map(id=>component.byItemCents[id]);
      if(amounts.some(amount=>!valid(amount))) throw new Error("Valor individual inválido: "+key);
    } else if(component.kind==="shared") {
      if (key==="ii" || key==="selectiveTax" || key==="cideFuel" || key==="antidumping" || key==="countervailing" || key==="safeguard") {
        // Product-specific taxes/rights must come from their own legally
        // established calculation; a zero shared amount is safe.
        if(component.totalCents!==0) throw new Error("Componente específico exige individualização: "+key);
      }
      amounts=exactAllocate(component.totalCents,input.items.map(item=>key==="afrmm"?item.netWeightGrams:item.customsValueCents));
    } else throw new Error("Tipo de componente inválido: "+key);
    amounts.forEach((amount,index)=>{bases[index][key]=amount});
  }
  return bases.map((baseCents,index)=>({itemId:ids[index],baseCents}));
}

export function estimateAllocatedStandardRTC2027(input: RTCAllocationInput & {date:string; confirmedStandardItemIds:string[]}) {
  const allocated=allocateRTCImportComponents(input);
  const confirmed=new Set(input.confirmedStandardItemIds);
  if(allocated.some(item=>!confirmed.has(item.itemId))) return {status:"blocked" as const,reason:"unresolved_treatment"};
  const items=allocated.map(item=>({...item,estimate:calculateConsumptionImport2027({date:input.date,treatment:"standard_confirmed",baseCents:item.baseCents})}));
  if(items.some(item=>item.estimate.status!=="estimated_component")) return {status:"blocked" as const,reason:"component_requires_validation"};
  return {status:"estimated_components_only" as const,items};
}
