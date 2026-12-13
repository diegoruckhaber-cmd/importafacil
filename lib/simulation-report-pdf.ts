import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { SavedSimulationRecord } from "./simulation-record";

export function reportNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const n = Number(value); return Number.isFinite(n) ? n : null;
}
export function reportCurrency(value: unknown, currency: "BRL" | "USD", digits = 2) {
  const n = reportNumber(value);
  return n === null ? "A validar" : (currency === "BRL" ? "R$ " : "USD ") + n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const A4 = { width: 595.28, height: 841.89 };
const BLUE = rgb(0.145, 0.388, 0.922);
const BLUE_DARK = rgb(0.07, 0.16, 0.34);
const BLUE_SOFT = rgb(0.94, 0.97, 1);
const TEXT = rgb(0.07, 0.10, 0.16);
const MUTED = rgb(0.40, 0.47, 0.56);
const BORDER = rgb(0.82, 0.86, 0.91);
const LINE = rgb(0.88, 0.91, 0.94);
const SOFT = rgb(0.97, 0.98, 0.99);
const GREEN = rgb(0.04, 0.55, 0.38);
const GREEN_SOFT = rgb(0.92, 0.98, 0.95);
const AMBER_SOFT = rgb(1, 0.98, 0.90);

const money = (value: unknown) => value == null || !Number.isFinite(Number(value)) ? "A validar" : Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const usd = (value: unknown) => value == null || !Number.isFinite(Number(value)) ? "A validar" : Number(value).toLocaleString("pt-BR", { style: "currency", currency: "USD" }).replace("US$", "USD");
const pct = (value: unknown) => value == null || !Number.isFinite(Number(value)) ? "-" : Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
const num = (value: unknown, digits = 2) => value == null || !Number.isFinite(Number(value)) ? "A validar" : Number(value).toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

function taxLinePct(line: any) {
  if (!line) return null;
  if (line.displayRate != null && Number.isFinite(Number(line.displayRate))) return Number(line.displayRate);
  if (line.rate != null && Number.isFinite(Number(line.rate))) return Number(line.rate) * 100;
  return null;
}

function labelRegime(value: unknown) {
  const labels: Record<string, string> = {
    "lucro-real": "Lucro Real",
    "lucro-presumido": "Lucro Presumido",
    "simples-nacional": "Simples Nacional",
    "nao-informado": "Não informado",
  };
  return labels[String(value)] || "Não informado";
}

function labelApplication(value: unknown) {
  const labels: Record<string, string> = {
    commercial_resale: "Revenda",
    industrialization: "Industrialização",
    use_consumption: "Uso e consumo",
  };
  return labels[String(value)] || "Não informada";
}

function labelTransport(value: unknown) {
  const labels: Record<string, string> = {
    maritime_long_course: "Marítimo - longo curso",
    air: "Aéreo",
    road: "Rodoviário",
    other: "Outro",
  };
  return labels[String(value)] || String(value || "Não informado");
}

function labelDeclaration(value: unknown) {
  return String(value || "").toLowerCase() === "duimp" ? "DUIMP" : String(value || "DI").toUpperCase();
}

function safeName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "simulacao-importacao";
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = String(text || "").split(/\s+/).filter(Boolean).flatMap(word => {
    if (font.widthOfTextAtSize(word, size) <= maxWidth) return [word];
    const parts: string[] = [];
    let part = "";
    for (const ch of word) {
      if (part && font.widthOfTextAtSize(part + ch, size) > maxWidth) { parts.push(part); part = ""; }
      part += ch;
    }
    if (part) parts.push(part);
    return parts;
  });
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate;
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function uniqueRateLabel(rows: any[], getter: (row: any) => number | null | undefined) {
  const values = rows
    .map(getter)
    .filter((value): value is number => value != null && Number.isFinite(Number(value)))
    .map((value) => Number(Number(value).toFixed(6)));
  const unique = [...new Set(values)];
  if (!unique.length) return "";
  if (unique.length === 1) return pct(unique[0]);
  return "por item";
}

function defenseRateLabel(row: any) {
  const d = row?.federal?.defenseCommercial;
  if (d?.rate == null) return "-";
  const value = Number(d.rate).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (d.unit === "AD_VALOREM") return value + "%";
  const units: Record<string, string> = {
    USD_PER_KG: "USD/kg",
    USD_PER_TON: "USD/t",
    USD_PER_UNIT: "USD/un.",
    USD_PER_PAIR: "USD/par",
    USD_PER_THOUSAND_UNITS: "USD/mil un.",
    USD_PER_SQUARE_METER: "USD/m²",
  };
  return value + " " + (units[d.unit] || String(d.unit || ""));
}

function cleanAttention(points: unknown[]) {
  const seen = new Set<string>();
  return points
    .map((point) => String(point || "").replace(/https?:\/\/\S+/g, "").trim())
    .filter(Boolean)
    .filter((point) => !/\bresolved\b|Fundamento:/i.test(point))
    .filter((point) => {
      if (seen.has(point)) return false;
      seen.add(point);
      return true;
    });
}

export async function buildSimulationReportPdf(sim: Pick<SavedSimulationRecord, "name" | "input" | "result" | "created_at">) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const result: any = sim.result || {};
  const summary: any = result.summary || {};
  const items: any[] = Array.isArray(result.items) ? result.items : [];
  const attention = cleanAttention(Array.isArray(result.attentionPoints) ? result.attentionPoints : []);
  const legalTrace: any[] = Array.isArray(result.legalTrace) ? result.legalTrace : [];
  const input: any = sim.input || {};
  const margin = 20;
  const contentWidth = A4.width - margin * 2;
  let page!: PDFPage;
  let y = 0;

  const addPage = () => {
    page = pdf.addPage([A4.width, A4.height]);
    y = A4.height - 29;
    if (pdf.getPageCount() > 1) {
      page.drawText("ImportaFácil", { x: margin, y, size: 15, font: bold, color: BLUE_DARK });
      const continuation = "SIMULAÇÃO DE IMPORTAÇÃO - CONTINUAÇÃO";
      page.drawText(continuation, { x: A4.width-margin-bold.widthOfTextAtSize(continuation,8),y:y+2,size:8,font:bold,color:TEXT });
      y-=13;
      page.drawLine({start:{x:margin,y},end:{x:A4.width-margin,y},thickness:1,color:BLUE});
      y-=17;
    }
  };

  const ensure = (height: number) => {
    if (y - height < 72) addPage();
  };

  const text = (value: string, x: number, size = 7.5, color = TEXT, font: PDFFont = regular, maxWidth?: number, lineHeight?: number) => {
    const lines = maxWidth ? wrapText(value, font, size, maxWidth) : [value];
    const lh = lineHeight || size * 1.25;
    for (const line of lines) {
      ensure(lh);
      page.drawText(line, { x, y, size, font, color });
      y -= lh;
    }
    return lines.length;
  };

  const section = (title: string) => {
    ensure(22);
    page.drawText(title.toUpperCase(), { x: margin, y, size: 8.1, font: bold, color: BLUE });
    y -= 5;
    page.drawLine({ start: { x: margin, y }, end: { x: A4.width - margin, y }, thickness: 1.05, color: BLUE });
    y -= 12;
  };

  const keyValueRow = (label: string, value: string, boldValue = false, accent = false) => {
    ensure(14);
    page.drawText(label, { x: margin, y, size: 7.2, font: regular, color: MUTED });
    const vFont = boldValue ? bold : regular;
    const vColor = accent ? GREEN : TEXT;
    const width = vFont.widthOfTextAtSize(value, 7.5);
    page.drawText(value, { x: A4.width - margin - width, y, size: 7.5, font: vFont, color: vColor });
    y -= 3;
    page.drawLine({ start: { x: margin, y }, end: { x: A4.width - margin, y }, thickness: 0.45, color: LINE });
    y -= 9;
  };

  const threeValueBand = (values: Array<{ label: string; value: string; accent?: boolean }>) => {
    ensure(50);
    const gap = 3;
    const width = (contentWidth - gap * 2) / 3;
    values.forEach((entry, index) => {
      const x = margin + index * (width + gap);
      page.drawRectangle({
        x, y: y - 42, width, height: 42,
        color: entry.accent ? GREEN_SOFT : SOFT,
        borderColor: entry.accent ? rgb(0.62, 0.86, 0.76) : BORDER,
        borderWidth: 0.65,
      });
      page.drawText(entry.label.toUpperCase(), { x: x + 8, y: y - 12, size: 6.1, font: bold, color: MUTED });
      page.drawText(entry.value, { x: x + 8, y: y - 31, size: 12.1, font: bold, color: entry.accent ? GREEN : TEXT });
    });
    y -= 51;
  };

  addPage();

  page.drawText("ImportaFácil", { x: margin, y, size: 18, font: bold, color: BLUE_DARK });
  const reportTitle = "SIMULAÇÃO DE IMPORTAÇÃO";
  const reportSub = "PRÉ-ESTUDO TRIBUTÁRIO E FINANCEIRO";
  page.drawText(reportTitle, {
    x: A4.width - margin - bold.widthOfTextAtSize(reportTitle, 9.5), y: y + 2, size: 9.5, font: bold, color: TEXT,
  });
  page.drawText(reportSub, {
    x: A4.width - margin - bold.widthOfTextAtSize(reportSub, 7), y: y - 10, size: 7, font: bold, color: BLUE,
  });
  y -= 20;
  page.drawLine({ start: { x: margin, y }, end: { x: A4.width - margin, y }, thickness: 1.4, color: BLUE });
  y -= 13;

  const scenario = String(sim.name || input.scenarioName || "Simulação de importação");
  const reportDate = new Date(sim.created_at || Date.now()).toLocaleDateString("pt-BR");
  const meta = [
    ["SIMULAÇÃO", scenario],
    ["EMISSÃO", reportDate],
    ["DATA DA IMPORTAÇÃO", String(input.date || "-")],
    ["STATUS", result.status === "calculated" ? "Concluído" : result.status === "alert" ? "Concluído com alertas" : "Incompleto"],
  ];
  const metaW = contentWidth / 4;
  const metaHeight = Math.max(31, 23 + Math.max(...meta.map(([, value]) => wrapText(value, bold, 7.2, metaW - 12).length)) * 8);
  meta.forEach(([label, value], index) => {
    const x = margin + index * metaW;
    page.drawRectangle({ x, y: y - metaHeight, width: metaW, height: metaHeight, color: index % 2 ? rgb(0.985,0.99,1) : rgb(1,1,1), borderColor: BORDER, borderWidth: 0.55 });
    page.drawText(label, { x: x + 6, y: y - 9, size: 5.8, font: bold, color: MUTED });
    const valueLines = wrapText(value, bold, 7.2, metaW - 12);
    let my = y - 20;
    valueLines.forEach((line) => { page.drawText(line, { x: x + 6, y: my, size: 7.2, font: bold, color: TEXT }); my -= 8; });
  });
  y -= metaHeight + 9;

  section("Dados da operação");
  const operationRows = [
    "UF de destino: " + String(result.operation?.destinationUf || input.destinationUf || "-") + "    Regime: " + labelRegime(result.operation?.companyTaxRegime || input.companyTaxRegime) + "    Finalidade: " + (new Set(items.map((row,i)=>row.creditAnalysis?.application || input.items?.[i]?.destination)).size === 1 ? labelApplication(items[0]?.creditAnalysis?.application || input.items?.[0]?.destination) : "Múltiplas aplicações"),
    "Modal: " + labelTransport(input.transportMode) + "    Declaração: " + labelDeclaration(input.declarationType) + "    Câmbio: R$ " + num(result.operation?.exchange ?? input.exchange, 4),
    "Frete: " + usd(input.freight) + "    Seguro: " + usd(input.insurance) + "    Margem alvo padrão: " + pct(input.targetMarginPercent),
  ];
  operationRows.forEach((row) => {
    text(row, margin, 7.2, TEXT, regular, contentWidth, 9);
    y -= 1;
  });
  y -= 4;

  section("Mercadorias");
  // Executive cost matrix: each financial column has BRL and its USD equivalent.
  // Use the persisted item result, never the provisional break-even as net cost.
  const exchange = reportNumber(result.operation?.exchange ?? input.exchange);
  const toUsd = (value: number | null) => value != null && exchange != null && exchange > 0 ? value / exchange : null;
  const cols = [
    { w: 22, label: "CÓD." }, { w: 105, label: "DESCRIÇÃO" },
    { w: 46, label: "NCM" }, { w: 39, label: "QTD." },
    { w: 85, label: "BRUTO UNITÁRIO" }, { w: 85, label: "BRUTO TOTAL" },
    { w: 85, label: "LÍQUIDO UNITÁRIO" }, { w: contentWidth - 467, label: "LÍQUIDO TOTAL" },
  ].map((col, i, all) => ({ ...col, x: margin + all.slice(0,i).reduce((sum,c)=>sum+c.w,0) }));
  const fit = (value: string, x: number, baseline: number, width: number, font: PDFFont = regular, size = 7.1, right = false, color = TEXT) => {
    const measured = font.widthOfTextAtSize(value,size);
    const actual = measured > width ? size * width / measured : size;
    const w = font.widthOfTextAtSize(value,actual);
    page.drawText(value,{x:right?x+width-w:x,y:baseline,size:actual,font,color});
  };
  const tableHeader = () => {
    page.drawRectangle({ x: margin, y: y - 21, width: contentWidth, height: 21, color: SOFT });
    cols.forEach((col,i) => {
      fit(col.label,col.x+2,y-8,col.w-4,bold,6.2,i>=3,MUTED);
      if(i>=4) fit("(R$ / USD)",col.x+2,y-16,col.w-4,regular,5.9,true,MUTED);
    });
    y-=25;
  };
  const rowCost = (row:any,index:number) => {
    const source = input.items?.find((item:any)=>item.itemId===row.itemId) || input.items?.[index] || {};
    const quantity = reportNumber(row.quantity ?? source.quantity);
    const gross = reportNumber(row.calculation?.landedCostIncludingDefense);
    const net = reportNumber(row.commercial?.economicNetCostBrl);
    const unit = (value:number|null) => value!=null && quantity!=null && quantity>0 ? value/quantity : null;
    return { source,quantity,gross,net, grossUnit:unit(gross),netUnit:unit(net) };
  };
  const rowCosts = items.map(rowCost);
  ensure(55);tableHeader();
  const drawCost = (value:number|null, colIndex:number, baseline:number, unit=false, accent=false) => {
    const col=cols[colIndex], color=accent?GREEN:TEXT;
    fit(reportCurrency(value,"BRL",unit?4:2),col.x+2,baseline,col.w-4,bold,7.1,true,color);
    fit(reportCurrency(toUsd(value),"USD",unit?4:2),col.x+2,baseline-9,col.w-4,regular,6.7,true,color);
  };
  items.forEach((row,index)=>{
    const cost=rowCosts[index], source=cost.source;
    const name=String(row.name || source.name || row.itemId || "-");
    const nameLines=wrapText(name,regular,7,cols[1].w-5);
    // Very long descriptions continue on the technical pages instead of
    // forcing a single row past the printable area.
    const shown=nameLines.slice(0,5);
    if(nameLines.length>5) shown[4]="(descrição completa no detalhe)";
    const height=Math.max(24,shown.length*9+8);
    if(y-height<72){addPage();tableHeader();}
    if(index%2===1)page.drawRectangle({x:margin,y:y-height,width:contentWidth,height,color:SOFT});
    const baseline=y-8;
    fit(String(index+1).padStart(2,"0"),cols[0].x+2,baseline,cols[0].w-4,regular,7);
    shown.forEach((line,li)=>fit(line,cols[1].x+2,baseline-li*9,cols[1].w-4,regular,7));
    const ncm=String(row.ncm || source.ncm || "-").replace(/^(\d{4})(\d{2})(\d{2})$/,"$1.$2.$3");
    fit(ncm,cols[2].x+2,baseline,cols[2].w-4,regular,7);
    fit(cost.quantity===null?"A validar":cost.quantity.toLocaleString("pt-BR",{maximumFractionDigits:4}),cols[3].x+2,baseline,cols[3].w-4,regular,7,true);
    drawCost(cost.grossUnit,4,baseline,true);
    drawCost(cost.gross,5,baseline);
    drawCost(cost.netUnit,6,baseline,true);
    drawCost(cost.net,7,baseline,false,true);
    y-=height;
    page.drawLine({start:{x:margin,y},end:{x:A4.width-margin,y},thickness:0.45,color:LINE});
  });
  if(y-29<72){addPage();tableHeader();}
  page.drawRectangle({x:margin,y:y-27,width:contentWidth,height:27,color:GREEN_SOFT});
  fit("TOTAL GERAL",margin+2,y-10,150,bold,8,false,GREEN);
  // Quantities may use different commercial units. No mixed-unit grand total.
  fit("-",cols[3].x+2,y-10,cols[3].w-4,regular,7,true);
  drawCost(reportNumber(summary.grossDisbursementBrl??summary.landedCostBrl),5,y-10,false,true);
  drawCost(reportNumber(summary.economicNetCostBrl),7,y-10,false,true);
  y-=35;

  section("Principais valores");
  threeValueBand([
    { label: "Créditos recuperáveis", value: summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl) },
    { label: "Desembolso bruto", value: money(summary.grossDisbursementBrl ?? summary.landedCostBrl) },
    { label: "Custo líquido", value: summary.economicNetCostBrl == null ? "A validar" : money(summary.economicNetCostBrl), accent: true },
  ]);

  section("Resumo financeiro");
  ensure(28);
  page.drawText("IMPORTAÇÃO", { x: margin, y, size: 6.4, font: bold, color: BLUE_DARK }); y -= 11;
  const totalFobUsd = exchange && exchange > 0 && reportNumber(summary.merchandiseBrl) !== null ? reportNumber(summary.merchandiseBrl)! / exchange : null;
  keyValueRow("Valor FOB (USD)", usd(totalFobUsd), true);
  keyValueRow("Frete internacional (USD)", usd(input.freight || 0), true);
  keyValueRow("CFR (USD)", totalFobUsd != null && reportNumber(input.freight) != null ? usd(totalFobUsd + reportNumber(input.freight)!) : "A validar", true);
  keyValueRow("Seguro internacional", money(summary.insuranceBrl), false);
  if (summary.customsValueBrl != null) keyValueRow("Valor aduaneiro", money(summary.customsValueBrl), true, true);

  ensure(28);
  page.drawText("TRIBUTOS NA IMPORTAÇÃO", { x: margin, y, size: 6.4, font: bold, color: BLUE_DARK }); y -= 11;
  keyValueRow("II (" + (uniqueRateLabel(items, (row) => row.federal?.ii?.rate) || "por item") + ")", money(summary.iiBrl), false);
  keyValueRow("IPI (" + (uniqueRateLabel(items, (row) => row.federal?.ipi?.rate) || "por item") + ")", money(summary.ipiBrl), false);
  keyValueRow("PIS-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.pisImport)) || "por item") + ")", money(summary.pisImportBrl), false);
  keyValueRow("Cofins-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.cofinsImport)) || "por item") + ")", money(summary.cofinsImportBrl), false);
  keyValueRow("ICMS-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.icms) ?? row.calculation?.icmsNormalRate ?? row.state?.icmsGeneralRate) || "por item") + ")", money(summary.icmsImportBrl), false);
  keyValueRow("Defesa comercial", money(summary.defenseCommercialBrl), false);
  const totalTaxes = Number(summary.iiBrl || 0) + Number(summary.ipiBrl || 0) + Number(summary.pisImportBrl || 0) + Number(summary.cofinsImportBrl || 0) + Number(summary.icmsImportBrl || 0) + Number(summary.defenseCommercialBrl || 0);
  keyValueRow("Total de tributos e defesa comercial", [summary.iiBrl, summary.ipiBrl, summary.pisImportBrl, summary.cofinsImportBrl, summary.icmsImportBrl, summary.defenseCommercialBrl].every(v => v != null && Number.isFinite(Number(v))) ? money(totalTaxes) : "A validar", true, true);

  ensure(28);
  page.drawText("DESPESAS DA OPERAÇÃO", { x: margin, y, size: 6.4, font: bold, color: BLUE_DARK }); y -= 11;
  keyValueRow("Taxa Siscomex", money(summary.siscomexBrl), false);
  keyValueRow("Outras despesas informadas", money(summary.otherExpensesBrl), false);
  keyValueRow("Total de despesas", [summary.siscomexBrl,summary.otherExpensesBrl].every(v=>reportNumber(v)!==null)?money(Number(summary.siscomexBrl)+Number(summary.otherExpensesBrl)):"A validar",true,true);
  ensure(40);
  page.drawText("LOGÍSTICA", {x:margin,y,size:6.4,font:bold,color:BLUE_DARK}); y-=11;
  keyValueRow("AFRMM", money(summary.afrmmBrl), false);
  keyValueRow("Armazenagem", money(summary.storageBrl), false);
  keyValueRow("Total de logística local", [summary.afrmmBrl,summary.storageBrl].every(v=>reportNumber(v)!==null)?money(Number(summary.afrmmBrl)+Number(summary.storageBrl)):"A validar",true,true);

  ensure(28);
  page.drawText("CRÉDITOS RECUPERÁVEIS ESTIMADOS", { x: margin, y, size: 6.4, font: bold, color: BLUE_DARK }); y -= 11;
  const creditComplete=reportNumber(summary.recoverableTaxCreditsBrl)!==null;
  keyValueRow("IPI", creditComplete?money(summary.ipiCreditBrl):"A validar", false);
  keyValueRow("ICMS", creditComplete?money(summary.icmsCreditBrl):"A validar", false);
  keyValueRow("PIS-Importação", creditComplete?money(summary.pisImportCreditBrl):"A validar", false);
  keyValueRow("Cofins-Importação", creditComplete?money(summary.cofinsImportCreditBrl):"A validar", false);
  keyValueRow("Total de créditos recuperáveis", summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl), true, true);

  ensure(28);
  page.drawText("FECHAMENTO DA OPERAÇÃO", { x: margin, y, size: 6.4, font: bold, color: BLUE_DARK }); y -= 11;
  const totalWeight = (input.items || []).reduce((sum: number, item: any) => sum + Number(item.weightKg || 0), 0);
  keyValueRow("Peso líquido total", Number(totalWeight).toLocaleString("pt-BR",{maximumFractionDigits:2}) + " kg", false);
  keyValueRow("Desembolso bruto", money(summary.grossDisbursementBrl ?? summary.landedCostBrl), true, true);
  keyValueRow("Créditos recuperáveis", summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl), true);
  keyValueRow("Custo econômico líquido", summary.economicNetCostBrl == null ? "A validar" : money(summary.economicNetCostBrl), true, true);
  ensure(50);
  section("Formação do preço de venda estimado");
  keyValueRow("Receita alvo", money(summary.targetRevenueBrl), true);
  keyValueRow("Lucro estimado (antes dos tributos da venda)", money(summary.estimatedProfitBrl), true);

  {
    addPage();
    section("Detalhamento tributário por mercadoria");
    items.forEach((row,index)=>{
      const cost=rowCosts[index],source=cost.source;
      const heading=String(index+1).padStart(2,"0")+" - "+String(row.name||source.name||row.itemId||"-");
      ensure(58);
      text(heading,margin,8,TEXT,bold,contentWidth,10);
      text("NCM: "+String(row.ncm||source.ncm||"-")+" | Origem: "+String(row.origin||source.origin||"-")+" | Aplicação: "+labelApplication(row.creditAnalysis?.application||source.destination),margin,7,MUTED,regular,contentWidth,9);
      const ii=pct(row.federal?.ii?.rate),ipi=pct(row.federal?.ipi?.rate);
      const icms=pct(taxLinePct(row.calculation?.taxLines?.icms) ?? row.calculation?.icmsNormalRate ?? row.state?.icmsGeneralRate);
      text("II: "+ii+" | IPI: "+ipi+" | ICMS: "+icms+" | PIS-Importação: "+pct(taxLinePct(row.calculation?.taxLines?.pisImport))+" | Cofins-Importação: "+pct(taxLinePct(row.calculation?.taxLines?.cofinsImport)),margin,7,TEXT,regular,contentWidth,9);
      text("Defesa comercial: "+defenseRateLabel(row)+(row.federal?.mercosurEuPreference?.appliedPreference?" | Mercosul-UE aplicado":""),margin,7,TEXT,regular,contentWidth,9);
      text("Créditos: "+money(row.creditAnalysis?.totalRecoverableCredits)+" | Preço-alvo/un.: "+money(row.commercial?.targetSalePricePerUnitBrl),margin,7,TEXT,regular,contentWidth,9);
      y-=5;
    });
    y-=3;

    if (attention.length) {
      section("Pontos de atenção");
      attention.forEach((point, index) => {
        const lines = wrapText(point, regular, 7.3, contentWidth - 33);
        const h = Math.max(26, lines.length * 9 + 12);
        ensure(h + 5);
        page.drawRectangle({ x: margin, y: y - h + 5, width: contentWidth, height: h, color: AMBER_SOFT, borderColor: rgb(0.95,0.80,0.39), borderWidth: 0.55 });
        page.drawCircle({ x: margin + 12, y: y - 8, size: 6, color: rgb(0.98,0.87,0.52) });
        page.drawText(String(index + 1), { x: margin + 9.6, y: y - 10.4, size: 5.8, font: bold, color: TEXT });
        let py = y - 8;
        lines.forEach((line) => { page.drawText(line, { x: margin + 26, y: py, size: 7.3, font: regular, color: TEXT }); py -= 9; });
        y -= h + 5;
      });
      y -= 4;
    }

    if (legalTrace.length) {
      section("Rastreabilidade técnica");
      legalTrace.forEach((entry: any) => {
        const line = [entry.itemId, entry.treatment ?? entry.tax, entry.status, entry.legalFoundation ?? entry.legalBasis, entry.source, entry.validFrom && `Vigente desde ${entry.validFrom}`, entry.validUntil && `Até ${entry.validUntil}`, entry.reason, entry.sourceUrl].filter(Boolean).join(" | ");
        text(line, margin, 6.5, MUTED, regular, contentWidth, 8.3);
        y -= 1;
      });
    }

    y -= 5;
    section("Premissas e limitações");
    [
      "Este documento é um pré-estudo e reproduz os resultados calculados a partir das premissas informadas.",
      "O custo econômico líquido considera apenas créditos tributários estimados conforme regime tributário, aplicação da mercadoria e condições informadas.",
      "Benefícios, enquadramentos especiais, preferências tarifárias e medidas de defesa comercial devem ser validados com a documentação efetiva da operação.",
    ].forEach((note) => { text("- " + note, margin, 6.8, MUTED, regular, contentWidth, 8.5); y -= 2; });
  }

  const pages = pdf.getPages();
  pages.forEach((p, index) => {
    p.drawRectangle({x:margin,y:33,width:contentWidth,height:24,color:AMBER_SOFT,borderColor:BORDER,borderWidth:0.5});
    const disclaimer="Observação: valores estimados; sujeitos à conferência de câmbio, tributos, despesas e legislação vigente na data da nacionalização.";
    wrapText(disclaimer,regular,6.5,contentWidth-10).forEach((line,i)=>p.drawText(line,{x:margin+5,y:47-i*8,size:6.5,font:regular,color:MUTED}));
    p.drawLine({ start: { x: margin, y: 27 }, end: { x: A4.width - margin, y: 27 }, thickness: 0.55, color: BORDER });
    p.drawText("ImportaFácil - Simulador de Importação", { x: margin, y: 15, size: 6.2, font: regular, color: MUTED });
    const footer = "Valores estimados, sujeitos à conferência.  |  Página " + (index + 1) + " de " + pages.length;
    const w = regular.widthOfTextAtSize(footer, 6.2);
    p.drawText(footer, { x: A4.width - margin - w, y: 15, size: 6.2, font: regular, color: MUTED });
  });

  return pdf.save();
}

export async function downloadSimulationReportPdf(sim: Pick<SavedSimulationRecord, "name" | "input" | "result" | "created_at">) {
  const status = String(sim.result?.status || "");
  if (status !== "calculated" && status !== "alert") {
    throw new Error("O PDF executivo só pode ser gerado após a conclusão da simulação.");
  }
  const bytes = await buildSimulationReportPdf(sim);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName(String(sim.name || sim.input?.scenarioName || "simulacao-importacao")) + ".pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
