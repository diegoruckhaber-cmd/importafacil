/** Saved values are evidence, not a new calculation. Missing/invalid values
 * must never become zero, especially in legacy or incomplete records. */
export function savedFiniteNumber(value:unknown):number|null {
 if(typeof value==="number")return Number.isFinite(value)?value:null;
 if(typeof value!=="string"||!value.trim())return null;
 const n=Number(value);
 return Number.isFinite(n)?n:null;
}
export function savedMoneyLabel(value:unknown){
 const n=savedFiniteNumber(value);
 return n===null?"A validar":n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
}
export function savedRateLabel(value:unknown){
 const n=savedFiniteNumber(value);
 return n===null?"-":n.toLocaleString("pt-BR",{maximumFractionDigits:4})+"%";
}
export function savedGrossLabel(summary:Record<string,unknown>){
 return savedMoneyLabel(summary.grossDisbursementBrl??summary.landedCostBrl);
}
