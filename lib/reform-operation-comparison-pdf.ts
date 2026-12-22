/** Stage 117. Standalone, client-generated preview. Never a saved or official V2 report. */
import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFPage} from "pdf-lib";
import {calculateOperationComparison,operationComparisonRows,type ComparisonSource,type OperationComparisonInput} from "./reform-operation-comparison.ts";
import {REFORM_2027_BASE_FIELDS,REFORM_2027_SOURCES} from "./reform-2027-import-preview.ts";
import {SALE_2027_SOURCES} from "./reform-2027-sale-preview.ts";

const A4=[595.28,841.89] as const;
const M=31,W=A4[0]-2*M;
const BLUE=rgb(.1686,.3961,.9686),DARK=rgb(.0431,.0824,.1882),TEXT=rgb(.0824,.1255,.2),MUTED=rgb(.4,.4392,.5216),SOFT=rgb(.9333,.9569,1),LINE=rgb(.8157,.8353,.8667),ALT=rgb(.9686,.9725,.9843),WHITE=rgb(1,1,1);
const money=(n:number)=>!Number.isFinite(n)?"A validar":Math.abs(n)>=1e13?"R$ "+n.toExponential(3).replace(".",","):"R$ "+(Math.abs(n)<.005?0:n).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=(n:number)=>n.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
const date=(v:string)=>v.split("-").reverse().join("/");
const amount=(v:string)=>Number(v.trim().replace(",","."));
const qty=(n:number)=>Math.abs(n)>=1e12||n<.000001?n.toExponential(5).replace(".",","):n.toLocaleString("pt-BR",{maximumFractionDigits:8});
// Embedded standard Helvetica uses WinAnsi; preserve Latin accents and supported
// punctuation, and replace only unsupported characters without crashing a download.
function safe(v:unknown){
 return String(v??"").normalize("NFC").replace(/\s+/gu," ").replace(/[\u2010-\u2015\u2212]/g,"-").replace(/[^\x20-\x7E\xA0-\xFF\u20AC\u2018\u2019\u201C\u201D\u2022\u2026]/gu,"?").trim();
}
function short(v:unknown,max:number){const s=safe(v);return s.length>max?s.slice(0,max-3)+"...":s;}
type Cell=string;
type Row={cells:Cell[];total?:boolean};
const R=(cells:Cell[],total=false):Row=>({cells,total});
export function prepareOperationComparisonReport(source:ComparisonSource,input:OperationComparisonInput){
 const r=calculateOperationComparison(source,input);
 if(r.status!=="preview"||r.official!==false)throw new Error("Calcule e confirme todas as premissas do comparativo antes de gerar o PDF.");
 const s=r.source,a=r.sale2026,b=r.sale2027,imp=r.import2027,c=r.cost2027;
 if(b.outputMode!=="rates"||b.icmsBaseBrl===null||b.ipiBaseBrl===null||b.icmsRatePercent===null||b.ipiRatePercent===null)throw new Error("Premissas de saída incompletas.");
 const comparison=operationComparisonRows(r).map(([l,x,y],i)=>R([l,money(x),money(y),money(y-x)],i===2||i===11||i===12));
 const imports26=[
  R(["II",money(s.taxes.ii),"Não considerado"]),R(["IPI",money(s.taxes.ipi),money(s.credits.ipi)]),
  R(["ICMS",money(s.taxes.icms),money(s.credits.icms)]),R(["PIS-Importação",money(s.taxes.pis),money(s.credits.pis)]),
  R(["Cofins-Importação",money(s.taxes.cofins),money(s.credits.cofins)]),
  R(["Desembolso bruto",money(s.grossBrl),""],true),R(["Créditos recuperáveis","",money(s.creditBrl)],true),R(["Custo econômico líquido",money(s.netBrl),""],true),
 ];
 const base27=REFORM_2027_BASE_FIELDS.map(f=>R([f.label,f.legal,money(amount(input.import2027.amounts[f.key]))]));
 base27.push(R(["Base CBS/IBS", "Total",money(imp.baseBrl)],true));
 const imports27=[
  R(["CBS",pct(imp.rates.cbsPercent),money(imp.cbsBrl),money(amount(input.credits.cbs))]),
  R(["IBS estadual",pct(imp.rates.ibsStatePercent),money(imp.ibsStateBrl),"-"]),
  R(["IBS municipal",pct(imp.rates.ibsMunicipalPercent),money(imp.ibsMunicipalBrl),"-"]),
  R(["IBS total",pct(imp.rates.ibsStatePercent+imp.rates.ibsMunicipalPercent),money(imp.ibsBrl),money(amount(input.credits.ibs))]),
  R(["IPI","Informado",money(c.ipiBrl),money(amount(input.credits.ipi))]),
  R(["ICMS","Informado",money(c.icmsBrl),money(amount(input.credits.icms))]),
  R(["Despesas fora da base","-",money(c.outsideBrl),"-"]),
  R(["Desembolso bruto","",money(c.grossBrl),""] ,true),
  R(["Créditos recuperáveis","","",money(c.creditsBrl)],true),
  R(["Custo econômico líquido","",money(c.netBrl),""],true),
 ];
 const sales=[
  R(["Custo líquido do lote",money(s.netBrl),money(c.netBrl)]),
  R(["Margem comercial alvo",pct(amount(input.targetMargin)),pct(amount(input.targetMargin))]),
  R(["Base comercial sem tributos",money(a.baseBrl),money(b.baseBrl)],true),
  R(["Diferença comercial sobre custo",money(a.baseBrl-s.netBrl),money(b.commercialDifferenceBrl)]),
  R(["Base PIS/Cofins",money(a.pisCofinsBaseBrl),"Não aplicável"]),
  R(["PIS - alíquota / valor",pct(a.rates.pis)+" | "+money(a.pisBrl),"-"]),
  R(["Cofins - alíquota / valor",pct(a.rates.cofins)+" | "+money(a.cofinsBrl),"-"]),
  R(["Base CBS/IBS","Não aplicável",money(b.baseBrl)]),
  R(["CBS - alíquota / valor","-",pct(b.rates.cbsPercent)+" | "+money(b.cbsBrl)]),
  R(["IBS estadual - alíquota / valor","-",pct(b.rates.ibsStatePercent)+" | "+money(b.ibsStateBrl)]),
  R(["IBS municipal - alíquota / valor","-",pct(b.rates.ibsMunicipalPercent)+" | "+money(b.ibsMunicipalBrl)]),
  R(["Base ICMS",money(a.icmsBaseBrl),money(b.icmsBaseBrl)]),
  R(["ICMS - alíquota / valor",pct(a.rates.icms)+" | "+money(a.icmsBrl),pct(b.icmsRatePercent)+" | "+money(b.icmsOutputBrl)]),
  R(["Base IPI",money(a.ipiBaseBrl),money(b.ipiBaseBrl)]),
  R(["IPI - alíquota / valor",pct(a.rates.ipi)+" | "+money(a.ipiBrl),pct(b.ipiRatePercent)+" | "+money(b.ipiOutputBrl)]),
  R(["Tributos estimados da venda",money(a.saleTaxesBrl),money(b.saleTaxesBrl)],true),
  R(["Total estimado da venda",money(a.commercialTotalBrl),money(b.commercialTotalBrl)],true),
 ];
 return {r,comparison,imports26,base27,imports27,sales};
}

export async function buildOperationComparisonPdf(source:ComparisonSource,input:OperationComparisonInput,generatedAt=new Date(),options:{suppressPageLabels?:boolean}={}){
 const model=prepareOperationComparisonReport(source,input);
 const {r}=model;
 const pdf=await PDFDocument.create(), regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 pdf.setTitle("ImportaFácil - Comparativo 2026 x 2027 - Prévia não oficial");
 pdf.setSubject("Comparativo hipotético independente de importação e venda");pdf.setAuthor("ImportaFácil");pdf.setCreator("ImportaFácil");
 pdf.setCreationDate(generatedAt);pdf.setModificationDate(generatedAt);
 let page:PDFPage;let y=0;
 const tw=(v:string,f:PDFFont,size:number)=>f.widthOfTextAtSize(v,size);
 const put=(v:unknown,x:number,top:number,size=9,font=regular,color=TEXT,align:"left"|"right"="left",width=Infinity)=>{
  let text=safe(v),sz=size;const w=tw(text,font,sz);
  if(w>width)sz=Math.max(6.5,sz*width/w);
  if(tw(text,font,sz)>width){while(text.length&&tw(text+"...",font,sz)>width)text=text.slice(0,-1);text+="...";}
  page.drawText(text,{x:align==="right"?x-tw(text,font,sz):x,y:A4[1]-top-sz,size:sz,font,color});
 };
 const rect=(x:number,top:number,w:number,h:number,color=SOFT,borderColor?:ReturnType<typeof rgb>)=>page.drawRectangle({x,y:A4[1]-top-h,width:w,height:h,color,...(borderColor?{borderColor,borderWidth:.55}:{})});
 const line=(top:number,color=LINE)=>page.drawLine({start:{x:M,y:A4[1]-top},end:{x:A4[0]-M,y:A4[1]-top},color,thickness:.5});
 const wrap=(v:unknown,font:PDFFont,size:number,width:number)=>{
  const words=safe(v).split(" ").flatMap(w=>{const parts:string[]=[];let a="";for(const ch of w){if(a&&tw(a+ch,font,size)>width){parts.push(a);a="";}a+=ch;}if(a)parts.push(a);return parts;});
  const lines:string[]=[];let a="";for(const word of words){if(a&&tw(a+" "+word,font,size)>width){lines.push(a);a=word;}else a+=(a?" ":"")+word;}if(a)lines.push(a);return lines;
 };
 const para=(v:unknown,size=8.7,color=MUTED,leading=12)=>{
  for(const l of wrap(v,regular,size,W)){put(l,M,y,size,regular,color);y+=leading;}y+=3;
 };
 const section=(title:string)=>{
  rect(M,y,W,19,SOFT);rect(M,y,3,19,BLUE);put(title,M+9,y+4,10,bold,DARK);y+=25;
 };
 const table=(headers:string[],widths:number[],rows:Row[],height=18)=>{
  let x=M;rect(M,y,W,height,DARK);
  headers.forEach((h,i)=>{put(h,i===0?x+7:x+widths[i]-7,y+(height-8.2)/2,8.2,bold,WHITE,i===0?"left":"right",widths[i]-14);x+=widths[i]});
  y+=height;
  rows.forEach((r,i)=>{
   rect(M,y,W,height,r.total?SOFT:i%2===0?ALT:WHITE);
   let x=M;r.cells.forEach((c,j)=>{const align=j===0?"left":"right";put(c,align==="left"?x+7:x+widths[j]-7,y+(height-8.55)/2,8.55,r.total?bold:regular,r.total?DARK:TEXT,align,widths[j]-14);x+=widths[j]});y+=height;
  });line(y);y+=11;
 };
 const start=(heading:string,subtitle:string)=>{
  page=pdf.addPage([...A4]);put("IMPORTA",M,23,16,bold,DARK);put("FÁCIL",M+tw("IMPORTA",bold,16)+3,23,16,bold,BLUE);
  put("REFORMA TRIBUTÁRIA",A4[0]-M,25,9,bold,DARK,"right");put("PRÉVIA NÃO OFICIAL",A4[0]-M,38,8,bold,BLUE,"right");
  rect(M,52,W,1.6,BLUE);
  put(heading,M,68,23,bold,DARK);put(subtitle,M,101,9.3,regular,MUTED);y=122;
 };
 function finish(){if(y>778)throw new Error("O conteúdo do relatório excedeu o espaço de página.");}
 const generatedLabel=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric"}).format(generatedAt);

 // 1 - summary; same data and delta as UI.
 start("Importação e venda | 2026 x 2027","Dois cenários independentes • Valores em reais • Mesmo lote e margem comercial");
 const name=short(source.name,140),origin=short(source.origin,65);
 rect(M,y,W,72,ALT,LINE);put("MERCADORIA",M+10,y+7,7.8,bold,MUTED);
 let top=y+18;for(const l of wrap(name,bold,11,W-20).slice(0,2)){put(l,M+10,top,11,bold,DARK);top+=13;}
 put("NCM "+source.ncm+"   |   Quantidade: "+qty(source.quantity)+"   |   Origem: "+origin,M+10,y+47,8.7,regular,TEXT,"left",W-20);
 put("UF importação: "+source.uf+"   |   "+(source.regime==="lucro-real"?"Lucro Real":"Lucro Presumido")+"   |   Margem comum: "+pct(amount(input.targetMargin)),M+10,y+59,8.7,regular,TEXT,"left",W-20);y+=84;
 const cards=[["Variação desembolso bruto",money(r.delta.grossBrl),"2027 menos 2026"],["Variação custo líquido",money(r.delta.netBrl),"2027 menos 2026"],["Variação total da venda",money(r.delta.priceBrl),pct(r.delta.pricePercent)+" vs. 2026"]];
 const cardW=(W-16)/3;
 cards.forEach(([label,value,caption],i)=>{const x=M+i*(cardW+8);rect(x,y,cardW,62,SOFT,LINE);rect(x,y,cardW,3,BLUE);put(label,x+9,y+10,8.7,bold,DARK,"left",cardW-18);put(value,x+9,y+25,17,bold,BLUE,"left",cardW-18);put(caption,x+9,y+47,8,regular,MUTED,"left",cardW-18);});y+=75;
 section("Comparativo econômico e faturamento");
 table(["Valores do lote (R$)","2026","2027","Diferença"],[206,109,109,W-424],model.comparison,22);
 para("Diferença = 2027 menos 2026. Valores unitários usam a mesma quantidade; diferenças unitárias calculadas antes da apresentação com duas casas decimais.");
 para("O custo de 2026 é obtido da simulação recém-calculada. Em 2027, os componentes e créditos são informados e confirmados separadamente. Os cenários não representam uma operação de transição entre exercícios.");
 finish();

 // 2 - the known 2026 subtotals and the independent 2027 import memory.
 start("Memória da nacionalização","Composição dos valores de importação e dos créditos atribuíveis ao lote");
 section("2026 | Tributos e custo apurados pelo simulador");
 table(["Componente","Valor estimado","Crédito estimado"],[W-248,124,124],model.imports26,15);
 para("O desembolso inclui demais componentes do custo do simulador de 2026, não detalhados nesta prévia. Os tributos listados não devem ser somados novamente ao total.",8.2,MUTED,10);
 section("2027 | Composição da base de CBS e IBS");
 table(["Componente da base","Referência","Valor informado"],[W-227,111,116],model.base27,15);
 section("2027 | Tributos, despesas e créditos");
 table(["Componente","Alíquota","Valor estimado","Crédito informado"],[W-310,86,112,112],model.imports27,15);
 para("IBS total é a soma do IBS estadual e municipal; o crédito de IBS é informado de forma agregada. Desembolso = base + CBS + IBS total + IPI + ICMS + despesas fora da base; custo líquido = desembolso menos créditos.",8.1,MUTED,10);
 finish();

 // 3 - sale tax arithmetic, dates, conditions and provenance.
 start("Memória da formação de venda","Premissas confirmadas pelo usuário; apuração comercial, não emissão fiscal");
 const modal=input.modality==="own_resale"?"Revenda própria":"Revenda própria por encomenda";
 rect(M,y,W,54,ALT,LINE);put(modal+"   |   Vendedor: "+input.rateOutput.sourceUf+"   |   Comprador: "+input.rateOutput.destinationUf,M+10,y+7,9.2,bold,DARK);
 put("2026: registro "+date(source.registrationDate)+"   |   liberação "+date(input.release2026)+"   |   venda "+date(input.sale2026.referenceDate),M+10,y+22,8.5,regular,TEXT);
 put("2027: registro "+date(input.import2027.registrationDate)+"   |   liberação "+date(input.import2027.releaseDate)+"   |   venda "+date(input.supply2027),M+10,y+36,8.5,regular,TEXT);y+=65;
 section("Bases, alíquotas validadas e tributos de saída");
 table(["Componente","2026","2027"],[W-308,154,154],model.sales,18);
 para("Base comercial = custo líquido / (1 - margem alvo), arredondada conforme o motor. 2026: PIS/Cofins e ICMS por dentro, IPI por fora. 2027: CBS/IBS sobre a base comercial; ICMS por dentro, IPI por fora. ICMS 2027 "+(r.sale2027.icmsConsumptionTreatment==="include"?"inclui":"exclui")+" CBS/IBS conforme premissa informada.",8.4,TEXT,10.5);
 para("Referência fiscal de saída 2027 informada: "+r.sale2027.legalReference,8.4,TEXT,10.5);
 section("Escopo, premissas e referências");
 para("Cenários B2B de revenda ordinária; mesmo item, quantidade e regime. Considera dispensa de recolhimento CBS/IBS de 2026 (art. 348) e tributação integral de referência em 2027 (cClassTrib 000001). Exclui regimes especiais de saída, transição, ST, DIFAL, FCP e créditos anteriores. Créditos estimados não equivalem a saldo fiscal disponível. O faturamento antecede créditos de saída, IRPJ/CSLL e despesas não informadas.",8.2,MUTED,10);
 para("LC 214/2025 (arts. 12, 69 e 348), LC 87/1996 e tratamento confirmado pelo usuário. Referências do motor revisadas em "+date(r.import2027.rates.reviewedOn)+".",8.2,MUTED,10);
 para(REFORM_2027_SOURCES.law+"  |  "+SALE_2027_SOURCES.icms,7.5,BLUE,9.5);
 finish();

 pdf.getPages().forEach((p,i)=>{
  page=p;rect(M,785,W,22,SOFT,LINE);put("Estimativa não homologada • Não é NF-e, saldo fiscal ou cálculo oficial de 2027.",M+8,791,7.8,bold,DARK,"left",W-16);
  line(813);if(!options.suppressPageLabels){put("ImportaFácil | Gerado em "+generatedLabel,M,820,7,regular,MUTED);
  put("Página "+(i+1)+" de "+pdf.getPageCount(),A4[0]-M,820,7,regular,MUTED,"right");}
 });
 return pdf.save();
}
export async function downloadOperationComparisonPdf(source:ComparisonSource,input:OperationComparisonInput){
 const bytes=await buildOperationComparisonPdf(source,input);
 const blob=new Blob([bytes as BlobPart],{type:"application/pdf"});const url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="ImportaFacil_Comparativo_2026_2027_Previa_"+source.ncm+".pdf";
 try{document.body.appendChild(a);a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
