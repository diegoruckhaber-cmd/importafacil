/** Calendar guard shared by dated calculation routes. Never infer a fiscal year
 * from an invalid or missing operation date. Historic rules are not certified
 * by this gate; it only prevents running the pre-2027 engine beyond its scope.
 */
export const TAX_2027_BLOCK_MESSAGE = "As regras da reforma tributária para fatos geradores a partir de 01/01/2027 ainda não estão homologadas no ImportaFácil. Nenhum cálculo oficial foi emitido para esta data.";
export function assessImportTaxDate(date: unknown): "supported" | "invalid_date" | "tax_regime_2027_not_homologated" {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "invalid_date";
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) return "invalid_date";
  return date >= "2027-01-01" ? "tax_regime_2027_not_homologated" : "supported";
}
export function importTaxDateMessage(status: ReturnType<typeof assessImportTaxDate>) {
  return status === "tax_regime_2027_not_homologated" ? TAX_2027_BLOCK_MESSAGE : "Informe uma data de importação válida (AAAA-MM-DD).";
}
export function requireSupportedImportTaxDate(date: unknown) {
  const status = assessImportTaxDate(date);
  if (status !== "supported") throw new Error(importTaxDateMessage(status));
}
export function currentBrazilCalendarDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}
