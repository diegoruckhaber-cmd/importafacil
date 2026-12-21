/** Reviewed scope: eight conventional, complete imported vehicles from the 15V
 * catalogue. Decreto 12.549/2025, Annexes I–IV; TIPI consolidated Nov/2026.
 * A criterion is not presumed from the NCM or the absence of documentation.
 */
export type AutomotiveIpiContext = {
  confirmed?: boolean;
  propulsion?: "gasoline" | "diesel" | "ethanol" | "flex";
  efficiency?: "item2" | "item3" | "neither";
  powerKw?: number;
  safety?: boolean;
  recyclability?: "item17" | "item18" | "neither";
};
type Note = "87-13" | "87-14" | "none";
type Treatment = { ex: string; base: number; note: Note; label: string };
const passenger: Treatment = { ex: "", base: 6.3, note: "87-13", label: "Regra geral da NCM" };
const catalog: Record<string, readonly Treatment[]> = {
  "87032210": [passenger],
  "87032310": [passenger, { ex: "001", base: 9.78, note: "87-13", label: "EX 01 — cilindrada acima de 1.500 até 2.000 cm³" }],
  "87032410": [passenger],
  "87032490": [passenger],
  "87033310": [passenger],
  "87033390": [passenger],
  "87042190": [
    { ex: "", base: 0, note: "none", label: "Regra geral (exceto EX 01 e 02)" },
    { ex: "001", base: 3.9, note: "87-14", label: "EX 01 — camionetas, furgões, pick-ups e semelhantes" },
    { ex: "002", base: 6.5, note: "none", label: "EX 02 — carro-forte para transporte de valores" },
  ],
  "87043190": [
    { ex: "", base: 3.9, note: "87-14", label: "Regra geral (exceto EX 01)" },
    { ex: "001", base: 0, note: "none", label: "EX 01 — caminhão" },
  ],
};
const normalized = (ncm: string) => String(ncm ?? "").replace(/\D/g, "");
export function automotiveIpiTreatments(ncm: string): readonly Treatment[] {
  return catalog[normalized(ncm)] ?? [];
}
export function isAutomotiveIpiNcm(ncm: string) { return automotiveIpiTreatments(ncm).length > 0; }
export const AUTOMOTIVE_IPI_SOURCE = "https://planalto.gov.br/ccivil_03/_ato2023-2026/2025/decreto/d12549.htm";
export const AUTOMOTIVE_IPI_START = "2026-01-01";
export const AUTOMOTIVE_IPI_END = "2026-12-31";
export function isAutomotiveIpiDate(date: string) {
  if (!/^2026-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(date + "T00:00:00Z");
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0,10) === date;
}
const exNormalized = (ex?: string) => {
  const value = String(ex ?? "").trim();
  const match = value.match(/^(?:Ex\s*)?(\d{1,3})$/i);
  return match ? match[1].padStart(3,"0") : value;
};
export function selectedAutomotiveIpiTreatment(ncm: string, ex?: string, baseConfirmed?: boolean) {
  const treatments = automotiveIpiTreatments(ncm);
  const code = exNormalized(ex);
  if (code && baseConfirmed === true) return undefined;
  if (!code && treatments.length > 1 && baseConfirmed !== true) return undefined;
  return treatments.find(t => t.ex === code);
}
export function automotivePropulsions(ncm: string): readonly NonNullable<AutomotiveIpiContext["propulsion"]>[] {
  return /^(870333|870421)/.test(normalized(ncm)) ? ["diesel"] : ["gasoline","ethanol","flex"];
}
const passengerPower = [[55,-215],[66,-175],[72,-25],[85,0],[105,75],[132,150],[165,300],[200,350],[240,400],[290,625],[Infinity,650]];
const cargoPower = [[85,-25],[105,0],[132,25],[165,50],[240,100],[290,200],[Infinity,300]];
const propulsion = {
  "87-13": { gasoline:650, diesel:1200, ethanol:-50, flex:0 },
  "87-14": { gasoline:225, diesel:250, ethanol:-50, flex:0 },
};
const efficiency = { item2:-200, item3:-100, neither:0 };
const recycling = { item17:-200, item18:-100, neither:0 };
const isKey = <T extends object>(v: unknown, values: T): v is keyof T => typeof v === "string" && Object.prototype.hasOwnProperty.call(values,v);

/** Integer hundredths of percentage points avoid binary floating-point rounding
 * and mutually exclusive thresholds cannot be stacked. */
export function calculateAutomotiveIpi2026(ncm: string, date: string, ex?: string, baseConfirmed?: boolean, context?: AutomotiveIpiContext): { rate: number | null; treatment?: Treatment; reason: string; legalBasis: string } {
  const treatment = selectedAutomotiveIpiTreatment(ncm,ex,baseConfirmed);
  const legalBasis = "Decreto nº 11.158/2022 (TIPI), consolidada até novembro/2026; Decreto nº 12.549/2025, Anexos I–IV" + (treatment?.note && treatment.note !== "none" ? "; NC (" + treatment.note + "); Decreto nº 12.435/2025, Anexo III, itens 17 e 18" : "");
  const pending = (reason: string) => ({rate:null,treatment,reason,legalBasis});
  if (!isAutomotiveIpiDate(date)) return pending("IPI automotivo: esta homologação está limitada ao ano-calendário de 2026.");
  if (!treatment) return pending("IPI automotivo: confirme a regra geral ou selecione o EX correto da TIPI, sem combinações contraditórias.");
  if (!context || context.confirmed !== true) return pending("IPI automotivo: confirme o enquadramento documental de veículo novo completo importado, sem NC (87-15) ou tratamento especial.");
  const notice = "Enquadramento declarado pelo usuário; documentos e autorizações não verificados pelo sistema.";
  if (treatment.note === "none") return { rate:treatment.base,treatment,legalBasis,reason:`TIPI: base ${treatment.base}%; tratamento fora do escopo da NC (87-14). ${notice}` };
  if (!context.propulsion || !automotivePropulsions(ncm).includes(context.propulsion) ||
      !isKey(context.efficiency,efficiency) || typeof context.powerKw !== "number" || !Number.isFinite(context.powerKw) || context.powerKw <= 0 ||
      typeof context.safety !== "boolean" || !isKey(context.recyclability,recycling)) {
    return pending("IPI automotivo: informe os cinco critérios documentados e a potência em kW; confira se a propulsão é compatível com a NCM. Ausência de informação não equivale a não atendimento.");
  }
  const power = (treatment.note === "87-13" ? passengerPower : cargoPower).find(([limit])=>context.powerKw! <= limit)![1];
  const adjustments = [propulsion[treatment.note][context.propulsion],efficiency[context.efficiency],power,context.safety ? -100 : 0,recycling[context.recyclability]];
  const rate = Math.max(0,Math.round(treatment.base*100)+adjustments.reduce((a,b)=>a+b,0))/100;
  const labels = ["propulsão","eficiência","potência","segurança","reciclabilidade"];
  const points = adjustments.map((p,i)=>`${labels[i]} ${p >=0 ? "+" : ""}${p/100} p.p.`).join("; ");
  return { rate,treatment,legalBasis,reason:`TIPI: base ${treatment.base}%; NC (${treatment.note}): ${points}; IPI final ${rate}% (piso 0%). ${notice}` };
}
