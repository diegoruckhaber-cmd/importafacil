import {assessImportTaxDate} from "./import-tax-period.ts";

/** Notícia Siscomex Importação 113/2026: final shutdown for NEW DI/DSI registrations. */
export const DI_SHUTDOWN_DATE = "2026-12-11";
export const DI_SHUTDOWN_SOURCE = "https://www.gov.br/siscomex/pt-br/noticias/noticias-siscomex-importacao/Comunicados/importacao-no-2026-113/";
export const DI_SHUTDOWN_MESSAGE = "Novos registros de DI/DSI não são permitidos desde 11/12/2026 (Notícia Siscomex 113/2026). Selecione DUIMP para uma nova operação. Registros históricos anteriores permanecem preservados.";
export function requiresDuimp(date:unknown):boolean {
  return typeof date==="string" && assessImportTaxDate(date)!=="invalid_date" && date>=DI_SHUTDOWN_DATE;
}
export function defaultImportDeclaration(date:unknown):"di"|"duimp" {
  return requiresDuimp(date)?"duimp":"di";
}
export function assessImportDeclaration(date:unknown,declaration:unknown):"supported"|"di_registration_discontinued"|"invalid_declaration" {
  if(declaration===undefined||declaration==="duimp") return "supported";
  if(declaration!=="di") return "invalid_declaration";
  return requiresDuimp(date)?"di_registration_discontinued":"supported";
}
export function importDeclarationMessage(status:ReturnType<typeof assessImportDeclaration>) {
  return status==="di_registration_discontinued"?DI_SHUTDOWN_MESSAGE:"Informe uma declaração DI ou DUIMP válida.";
}

/** Fee estimate (Portaria ME 4.131/2021 and IN RFB 2.024/2021, art. 13
 * of IN SRF 680/2006). Quantity = equivalent additions, NOT necessarily items.
 * Rolled out for new V2 Duimp studies at the final DI shutdown. */
export const DUIMP_FEE_SOURCE = "https://www.gov.br/siscomex/pt-br/informacoes/perguntas-frequentes/perguntas-frequentes-importacao";
export function estimateDuimpSiscomexFee(additions:number):number {
  if(!Number.isSafeInteger(additions)||additions<1||additions>99999)throw new Error("Quantidade estimada de adições DUIMP inválida.");
  const tiers=[[2,3856],[5,3085],[10,2314],[20,1542],[50,771],[99999,386]];
  let cents=11567,previous=0;
  for(const [end,rate] of tiers){cents+=Math.max(0,Math.min(additions,end)-previous)*rate;previous=end;if(additions<=end)break;}
  return cents/100;
}
