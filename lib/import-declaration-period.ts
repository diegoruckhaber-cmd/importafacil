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

/** Fee under Portaria ME 4.131/2021 and IN RFB 2.024/2021, art. 13
 * of IN SRF 680/2006. One declaration, equivalent additions (not necessarily items).
 * Validity of this reviewed fee table does not homologate other historic taxes. */
export const DUIMP_FEE_SOURCE = "https://www.gov.br/siscomex/pt-br/informacoes/perguntas-frequentes/perguntas-frequentes-importacao";
export const SISCOMEX_FEE_SOURCE = "https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?captchafield=firstAccess&data=16%2F04%2F2021&jornal=515&pagina=18";
export const SISCOMEX_FEE_VALID_FROM = "2021-06-01";
export const SISCOMEX_FEE_REVIEWED_THROUGH = "2026-12-31";
export const SISCOMEX_FEE_RULE_ID = "siscomex-in-rfb-2024-2021";
export const SISCOMEX_FEE_BASIS = "Portaria ME 4.131/2021 e IN RFB 2.024/2021, art. 13 da IN SRF 680/2006";
export const SISCOMEX_FEE_DATE_MESSAGE = "A tabela de Taxa Siscomex deste motor foi revisada para registros de 01/06/2021 a 31/12/2026. Fora desse intervalo, a taxa exige validação específica; os registros já salvos não são alterados.";
export type AdditionsMode = "auto" | "manual";
export const ADDITIONS_MESSAGE = "Informe uma quantidade inteira de adições entre 1 e 99.999. No modo automático, a quantidade deve corresponder aos itens do estudo.";
export function isValidAdditions(value:unknown): value is number {
  return typeof value==="number" && Number.isSafeInteger(value) && value>=1 && value<=99999;
}
export function supportsSiscomexFeeDate(date:unknown):boolean {
  return typeof date==="string" && assessImportTaxDate(date)==="supported" && date>=SISCOMEX_FEE_VALID_FROM && date<=SISCOMEX_FEE_REVIEWED_THROUGH;
}
/** Missing mode in an older payload: same count as items means estimated,
 * differing explicit count is preserved as informed, never silently rounded. */
export function resolveImportAdditionCount(itemCount:number,additions:unknown,mode:unknown): {count:number;mode:AdditionsMode} | null {
  if(!isValidAdditions(itemCount)) return null;
  if(mode!==undefined && mode!=="auto" && mode!=="manual") return null;
  if(additions!==undefined && !isValidAdditions(additions)) return null;
  if(mode==="manual") return isValidAdditions(additions)?{count:additions,mode:"manual"}:null;
  if(mode==="auto") return additions===undefined||additions===itemCount?{count:itemCount,mode:"auto"}:null;
  return additions===undefined||additions===itemCount?{count:itemCount,mode:"auto"}:{count:additions as number,mode:"manual"};
}
export function estimateSiscomexFee(additions:number):number {
  if(!isValidAdditions(additions))throw new Error(ADDITIONS_MESSAGE);
  const tiers=[[2,3856],[5,3085],[10,2314],[20,1542],[50,771],[99999,386]];
  let cents=11567,previous=0;
  for(const [end,rate] of tiers){cents+=Math.max(0,Math.min(additions,end)-previous)*rate;previous=end;if(additions<=end)break;}
  return cents/100;
}
// Compatibility with the stage-113 calculator. Same tariff for DI and Duimp.
export const estimateDuimpSiscomexFee = estimateSiscomexFee;
