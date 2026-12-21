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
const BLUE = rgb(0.1686, 0.3961, 0.9686);
const BLUE_DARK = rgb(0.0431, 0.0824, 0.1882);
const BLUE_SOFT = rgb(0.9333, 0.9569, 1.0000);
const TEXT = rgb(0.0824, 0.1255, 0.2000);
const MUTED = rgb(0.4000, 0.4392, 0.5216);
const BORDER = rgb(0.8157, 0.8353, 0.8667);
const LINE = rgb(0.8941, 0.9059, 0.9255);
const SOFT = rgb(0.9686, 0.9725, 0.9843);
const TOTAL_BLUE = rgb(0.1922, 0.3725, 0.8863);
const TOTAL_SOFT = rgb(0.9333, 0.9569, 1.0000);
const AMBER_SOFT = rgb(0.99, 0.97, 0.92);

const money = (value: unknown) => reportCurrency(value, "BRL");
const usd = (value: unknown) => reportCurrency(value, "USD");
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
  const margin = 31;
  const contentWidth = A4.width - margin * 2;
  let page!: PDFPage;
  let y = 0;

  // Standard Helvetica is a metrically close, portable substitute for Arial.
  // Tracked bold headings echo the reference Arial Black without copying its font files.
  const trackedWidth = (value:string,size:number,spacing:number) => bold.widthOfTextAtSize(value,size)+Math.max(0,value.length-1)*spacing;
  const tracked = (value:string,x:number,baseline:number,size:number,spacing:number,color=TEXT,right=false) => {
    let px=right?x-trackedWidth(value,size,spacing):x;
    for(const ch of value){page.drawText(ch,{x:px,y:baseline,size,font:bold,color});px+=bold.widthOfTextAtSize(ch,size)+spacing;}
  };
  const rule=(baseline:number,color=LINE,thickness=0.45)=>page.drawLine({start:{x:margin,y:baseline},end:{x:A4.width-margin,y:baseline},color,thickness});
  const header = (continuation:boolean) => {
    const baseline=A4.height-37;
    tracked("IMPORTA",margin,baseline,14,1.1,TEXT);
    tracked("FÁCIL",margin+trackedWidth("IMPORTA",14,1.1)+1.1,baseline,14,1.1,BLUE);
    tracked(continuation?"SIMULAÇÃO DE IMPORTAÇÃO - CONTINUAÇÃO":"SIMULAÇÃO DE IMPORTAÇÃO",A4.width-margin,baseline+7,8.4,0.55,TEXT,true);
    tracked("PRÉ-ESTUDO TRIBUTÁRIO E FINANCEIRO",A4.width-margin,baseline-2,6.3,0.55,BLUE,true);
    rule(baseline-7,BLUE,1.65);
    y=baseline-(continuation?19:12);
  };
  const addPage = () => {
    page = pdf.addPage([A4.width, A4.height]);
    header(pdf.getPageCount()>1);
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
    ensure(32);
    tracked(title.toUpperCase(),margin,y-7,6.8,0.9,BLUE);
    rule(y-11,TEXT,0.8);
    y-=22;
  };

  const keyValueRow = (label: string, value: string, boldValue = false, accent = false) => {
    ensure(12);
    const font=accent?bold:regular;
    page.drawText(label,{x:margin,y:y-7.5,size:7.24,font,color:TEXT});
    const size=accent?7.7:7.24;
    const width=bold.widthOfTextAtSize(value,size);
    page.drawText(value,{x:A4.width-margin-width,y:y-7.5,size,font:bold,color:accent?TOTAL_BLUE:TEXT});
    rule(y-10,accent?TEXT:LINE,accent?0.7:0.4);
    y-=10.7;
  };

  const threeValueBand = (values: Array<{ label: string; value: string; accent?: boolean }>) => {
    ensure(31);
    const width=contentWidth/3;
    values.forEach((entry,index)=>{
      const x=margin+index*width;
      page.drawRectangle({x,y:y-26,width,height:26,color:entry.accent?TOTAL_SOFT:SOFT,borderColor:BORDER,borderWidth:0.55});
      if(index===0)page.drawRectangle({x,y:y-26,width:1.8,height:26,color:BLUE});
      tracked(entry.label.toUpperCase(),x+7,y-8,5.6,0.35,entry.accent?TOTAL_BLUE:MUTED);
      const size=Math.min(9.7,9.7*(width-14)/Math.max(1,bold.widthOfTextAtSize(entry.value,9.7)));
      page.drawText(entry.value,{x:x+7,y:y-20,size,font:bold,color:entry.accent?TOTAL_BLUE:TEXT});
    });
    y-=30;
  };

  addPage();

  const scenario = String(sim.name || input.scenarioName || "Simulação de importação");
  const reportDate = new Date(sim.created_at || Date.now()).toLocaleDateString("pt-BR");
  const meta = [
    ["SIMULAÇÃO", scenario],
    ["EMISSÃO", reportDate],
    ["DATA DA IMPORTAÇÃO", typeof input.date==="string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date.split("-").reverse().join("/") : "-"],
    ["STATUS", result.status === "calculated" ? "Concluído" : result.status === "alert" ? "Concluído com alertas" : "Incompleto"],
  ];
  const metaWidths=[contentWidth*0.42,contentWidth*0.16,contentWidth*0.20,contentWidth*0.22];
  const metaHeight=Math.max(27,18+Math.max(...meta.map(([,value],i)=>wrapText(value,bold,7.3,metaWidths[i]-8).length))*8);
  meta.forEach(([label,value],index)=>{
    const x=margin+metaWidths.slice(0,index).reduce((sum,w)=>sum+w,0);
    const w=metaWidths[index];
    page.drawRectangle({x,y:y-metaHeight,width:w,height:metaHeight,color:index===0?SOFT:rgb(1,1,1),borderColor:LINE,borderWidth:0.45});
    tracked(label,x+4,y-7,5.7,0.35,MUTED);
    wrapText(value,bold,7.3,w-8).forEach((line,i)=>page.drawText(line,{x:x+4,y:y-16-i*8,size:7.3,font:bold,color:TEXT}));
  });
  y-=metaHeight+4;

  section("Dados da operação");
  const operationRows = [
    "UF de destino: " + String(result.operation?.destinationUf || input.destinationUf || "-") + "    Regime: " + labelRegime(result.operation?.companyTaxRegime || input.companyTaxRegime) + "    Finalidade: " + (new Set(items.map((row,i)=>row.creditAnalysis?.application || input.items?.[i]?.destination)).size === 1 ? labelApplication(items[0]?.creditAnalysis?.application || input.items?.[0]?.destination) : "Múltiplas aplicações"),
    "Modal: " + labelTransport(input.transportMode) + "    Declaração: " + labelDeclaration(result.operation?.declarationType ?? input.declarationType) + "    Câmbio: R$ " + num(result.operation?.exchange ?? input.exchange, 4),
    "Frete: " + usd(input.freight) + "    Seguro: " + usd(input.insurance) + "    Margem alvo padrão: " + pct(input.targetMarginPercent),
  ];
  operationRows.forEach((row) => {
    text(row, margin, 7.24, TEXT, regular, contentWidth, 10);
    rule(y+1);
    y -= 2;
  });
  y -= 1;

  section("Mercadorias");
  // Executive cost matrix: each financial column has BRL and its USD equivalent.
  // Use the persisted item result, never the provisional break-even as net cost.
  const exchange = reportNumber(result.operation?.exchange ?? input.exchange);
  const toUsd = (value: number | null) => value != null && exchange != null && exchange > 0 ? value / exchange : null;
  const cols = [
    { w: 23, label: "CÓD." }, { w: 95, label: "DESCRIÇÃO" },
    { w: 45, label: "NCM" }, { w: 37, label: "QTD." },
    { w: 83, label: "BRUTO UNITÁRIO" }, { w: 83, label: "BRUTO TOTAL" },
    { w: 83, label: "LÍQUIDO UNITÁRIO" }, { w: contentWidth - 449, label: "LÍQUIDO TOTAL" },
  ].map((col, i, all) => ({ ...col, x: margin + all.slice(0,i).reduce((sum,c)=>sum+c.w,0) }));
  const fit = (value: string, x: number, baseline: number, width: number, font: PDFFont = regular, size = 7.1, right = false, color = TEXT) => {
    const measured = font.widthOfTextAtSize(value,size);
    const actual = measured > width ? size * width / measured : size;
    const w = font.widthOfTextAtSize(value,actual);
    page.drawText(value,{x:right?x+width-w:x,y:baseline,size:actual,font,color});
  };
  const tableHeader = () => {
    page.drawRectangle({ x: margin, y: y - 19, width: contentWidth, height: 19, color: rgb(1,1,1) });
    rule(y-19,TEXT,0.8);
    cols.forEach((col,i) => {
      fit(col.label,col.x+2,y-8,col.w-4,bold,6.2,i>=3,MUTED);
      if(i>=4) fit("(R$ / USD)",col.x+2,y-16,col.w-4,regular,5.9,true,MUTED);
    });
    y-=19;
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
    const col=cols[colIndex], color=accent?TOTAL_BLUE:TEXT;
    fit(reportCurrency(value,"BRL",unit?4:2),col.x+2,baseline,col.w-4,unit?regular:bold,7.24,true,color);
    fit(reportCurrency(toUsd(value),"USD",unit?4:2),col.x+2,baseline-8.5,col.w-4,unit?regular:bold,7.0,true,color);
  };
  items.forEach((row,index)=>{
    const cost=rowCosts[index], source=cost.source;
    const name=String(row.name || source.name || row.itemId || "-");
    const nameLines=wrapText(name,regular,7,cols[1].w-5);
    // Very long descriptions continue on the technical pages instead of
    // forcing a single row past the printable area.
    const shown=nameLines.slice(0,5);
    if(nameLines.length>5) shown[4]="(descrição completa no detalhe)";
    const height=Math.max(23,shown.length*9+7);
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
    drawCost(cost.net,7,baseline);
    y-=height;
    page.drawLine({start:{x:margin,y},end:{x:A4.width-margin,y},thickness:0.45,color:LINE});
  });
  if(y-29<72){addPage();tableHeader();}
  page.drawRectangle({x:margin,y:y-27,width:contentWidth,height:27,color:TOTAL_SOFT});
  fit("TOTAL GERAL",margin+2,y-10,150,bold,8,false,TOTAL_BLUE);
  // Quantities may use different commercial units. No mixed-unit grand total.
  fit("-",cols[3].x+2,y-10,cols[3].w-4,regular,7,true);
  drawCost(reportNumber(summary.grossDisbursementBrl??summary.landedCostBrl),5,y-10,false,true);
  drawCost(reportNumber(summary.economicNetCostBrl),7,y-10,false,true);
  rule(y-27,TEXT,0.9);
  y-=30;

  ensure(55);
  section("Principais valores");
  threeValueBand([
    { label: "Créditos recuperáveis", value: summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl) },
    { label: "Desembolso bruto", value: money(summary.grossDisbursementBrl ?? summary.landedCostBrl) },
    { label: "Custo líquido", value: summary.economicNetCostBrl == null ? "A validar" : money(summary.economicNetCostBrl), accent: true },
  ]);

  section("Resumo financeiro");
  const financialSection=(title:string,rows:number)=>{
    ensure(14+rows*10.7);
    tracked(title,margin,y-6.5,5.9,0.65,rgb(0.325,0.404,0.451));
    rule(y-9,TEXT,0.6);
    y-=10;
  };
  financialSection("IMPORTAÇÃO",5);
  const totalFobUsd = exchange && exchange > 0 && reportNumber(summary.merchandiseBrl) !== null ? reportNumber(summary.merchandiseBrl)! / exchange : null;
  keyValueRow("Valor FOB (USD)", usd(totalFobUsd), true);
  keyValueRow("Frete internacional (USD)", usd(input.freight), true);
  keyValueRow("FOB + frete (USD)", totalFobUsd != null && reportNumber(input.freight) != null ? usd(totalFobUsd + reportNumber(input.freight)!) : "A validar", true);
  keyValueRow("Seguro internacional", money(summary.insuranceBrl), false);
  if (summary.customsValueBrl != null) keyValueRow("Valor aduaneiro", money(summary.customsValueBrl), true, true);

  financialSection("TRIBUTOS NA IMPORTAÇÃO",7);
  keyValueRow("II (" + (uniqueRateLabel(items, (row) => row.federal?.ii?.rate) || "por item") + ")", money(summary.iiBrl), false);
  keyValueRow("IPI (" + (uniqueRateLabel(items, (row) => row.federal?.ipi?.rate) || "por item") + ")", money(summary.ipiBrl), false);
  keyValueRow("PIS-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.pisImport)) || "por item") + ")", money(summary.pisImportBrl), false);
  keyValueRow("Cofins-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.cofinsImport)) || "por item") + ")", money(summary.cofinsImportBrl), false);
  keyValueRow("ICMS-Importação (" + (uniqueRateLabel(items, (row) => taxLinePct(row.calculation?.taxLines?.icms) ?? row.calculation?.icmsNormalRate ?? row.state?.icmsGeneralRate) || "por item") + ")", money(summary.icmsImportBrl), false);
  keyValueRow("Defesa comercial", money(summary.defenseCommercialBrl), false);
  const totalTaxes = Number(summary.iiBrl || 0) + Number(summary.ipiBrl || 0) + Number(summary.pisImportBrl || 0) + Number(summary.cofinsImportBrl || 0) + Number(summary.icmsImportBrl || 0) + Number(summary.defenseCommercialBrl || 0);
  keyValueRow("Total de tributos e defesa comercial", [summary.iiBrl, summary.ipiBrl, summary.pisImportBrl, summary.cofinsImportBrl, summary.icmsImportBrl, summary.defenseCommercialBrl].every(v => v != null && Number.isFinite(Number(v))) ? money(totalTaxes) : "A validar", true, true);

  financialSection("DESPESAS DA OPERAÇÃO",3);
  const feeEstimate=result.operation?.importCharges?.siscomexEstimate;
  const feeLabel=feeEstimate&&Number.isSafeInteger(feeEstimate.additions)&&feeEstimate.additions>0
    ? `Taxa Siscomex (${feeEstimate.additions} ad. ${feeEstimate.mode==="manual"?"informadas":"estimadas"})`
    : "Taxa Siscomex";
  keyValueRow(feeLabel, money(summary.siscomexBrl), false);
  keyValueRow("Outras despesas informadas", money(summary.otherExpensesBrl), false);
  keyValueRow("Total de despesas", [summary.siscomexBrl,summary.otherExpensesBrl].every(v=>reportNumber(v)!==null)?money(Number(summary.siscomexBrl)+Number(summary.otherExpensesBrl)):"A validar",true,true);
  financialSection("LOGÍSTICA",3);
  keyValueRow("AFRMM", money(summary.afrmmBrl), false);
  keyValueRow("Armazenagem", money(summary.storageBrl), false);
  keyValueRow("Total de logística local", [summary.afrmmBrl,summary.storageBrl].every(v=>reportNumber(v)!==null)?money(Number(summary.afrmmBrl)+Number(summary.storageBrl)):"A validar",true,true);

  financialSection("CRÉDITOS RECUPERÁVEIS ESTIMADOS",5);
  const creditComplete=reportNumber(summary.recoverableTaxCreditsBrl)!==null;
  keyValueRow("IPI", creditComplete?money(summary.ipiCreditBrl):"A validar", false);
  keyValueRow("ICMS", creditComplete?money(summary.icmsCreditBrl):"A validar", false);
  keyValueRow("PIS-Importação", creditComplete?money(summary.pisImportCreditBrl):"A validar", false);
  keyValueRow("Cofins-Importação", creditComplete?money(summary.cofinsImportCreditBrl):"A validar", false);
  keyValueRow("Total de créditos recuperáveis", summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl), true, true);

  financialSection("FECHAMENTO DA OPERAÇÃO",4);
  const weights = (input.items || []).map((item:any)=>reportNumber(item.weightKg));
  const totalWeight = weights.length && weights.every((weight:number|null)=>weight!==null) ? weights.reduce((sum:number,weight:number)=>sum+weight,0) : null;
  keyValueRow("Peso líquido total", totalWeight===null?"A validar":num(totalWeight)+" kg", false);
  keyValueRow("Desembolso bruto", money(summary.grossDisbursementBrl ?? summary.landedCostBrl), true, true);
  keyValueRow("Créditos recuperáveis", summary.recoverableTaxCreditsBrl == null ? "A validar" : money(summary.recoverableTaxCreditsBrl), true);
  keyValueRow("Custo econômico líquido", summary.economicNetCostBrl == null ? "A validar" : money(summary.economicNetCostBrl), true, true);
  financialSection("FORMAÇÃO DO PREÇO DE VENDA ESTIMADO",2);
  keyValueRow("Receita alvo", money(summary.targetRevenueBrl), true);
  keyValueRow("Lucro estimado (antes dos tributos da venda)", money(summary.estimatedProfitBrl), true);

  {
    ensure(Math.min(155,32+items.length*58));
    section("Detalhamento tributário por mercadoria");
    items.forEach((row,index)=>{
      const cost=rowCosts[index],source=cost.source;
      const heading=String(index+1).padStart(2,"0")+" - "+String(row.name||source.name||row.itemId||"-");
      ensure(row.federal?.automotiveContributions ? 72 : 58);
      text(heading,margin,8,TEXT,bold,contentWidth,10);
      text("NCM: "+String(row.ncm||source.ncm||"-")+" | Origem: "+String(row.origin||source.origin||"-")+" | Aplicação: "+labelApplication(row.creditAnalysis?.application||source.destination),margin,7,MUTED,regular,contentWidth,9);
      const ii=pct(row.federal?.ii?.rate),ipi=pct(row.federal?.ipi?.rate);
      const icms=pct(taxLinePct(row.calculation?.taxLines?.icms) ?? row.calculation?.icmsNormalRate ?? row.state?.icmsGeneralRate);
      text("II: "+ii+" | IPI: "+ipi+" | ICMS: "+icms+" | PIS-Importação: "+pct(taxLinePct(row.calculation?.taxLines?.pisImport))+" | Cofins-Importação: "+pct(taxLinePct(row.calculation?.taxLines?.cofinsImport)),margin,7,TEXT,regular,contentWidth,9);
      if (row.federal?.automotiveContributions) {
        const c=row.federal.automotiveContributions;
        text("Base PIS/Cofins: "+money(row.calculation?.taxLines?.pisImport?.base)+" | Redução: "+pct(c.baseReductionPercent)+" | Adicional Cofins: "+pct(c.additionalRate)+" (sem crédito)",margin,7,TEXT,regular,contentWidth,9);
      }
      text("Defesa comercial: "+defenseRateLabel(row)+(row.federal?.mercosurEuPreference?.appliedPreference?" | Mercosul-UE aplicado":""),margin,7,TEXT,regular,contentWidth,9);
      text("Créditos: "+(row.creditAnalysis?.totalRecoverableCredits==null?"A validar":money(row.creditAnalysis.totalRecoverableCredits))+" | Preço-alvo/un.: "+money(row.commercial?.targetSalePricePerUnitBrl),margin,7,TEXT,regular,contentWidth,9);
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
    p.drawRectangle({x:margin,y:33,width:contentWidth,height:24,color:AMBER_SOFT,borderColor:rgb(0.76,0.61,0.31),borderWidth:0.7});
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

