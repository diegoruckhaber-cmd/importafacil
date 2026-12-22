/** Stage 118 — consolidated executive PDF with complete Stage 117 item memories. */
import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFPage} from "pdf-lib";
import {buildOperationComparisonPdf} from "./reform-operation-comparison-pdf.ts";
import {calculateMultiOperationComparison,type MultiComparisonInput,type MultiComparisonSource} from "./reform-multi-comparison.ts";
const W=595.28,H=841.89,M=31,C=W-M*2;
const BLUE=rgb(.1686,.3961,.9686),DARK=rgb(.0431,.0824,.1882),SOFT=rgb(.9333,.9569,1),ALT=rgb(.9686,.9725,.9843),MUTED=rgb(.4,.4392,.5216),WHITE=rgb(1,1,1);
const safe=(v:unknown)=>String(v??"").normalize("NFC").replace(/[^\x20-\x7E\xA0-\xFF\u20AC\u2022\u2026]/gu,"?").replace(/\s+/g," ").trim();
const money=(v:number)=>!Number.isFinite(v)?"A validar":Math.abs(v)>=1e13?"R$ "+v.toExponential(3).replace(".",","):"R$ "+(Math.abs(v)<.005?0:v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
export async function buildMultiOperationComparisonPdf(source:MultiComparisonSource,input:MultiComparisonInput,generatedAt=new Date()){
 const r=calculateMultiOperationComparison(source,input);
 if(r.status!=="preview"||r.official!==false)throw new Error("Conclua a comparação consolidada antes de gerar o PDF.");
 const pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 pdf.setTitle("ImportaFácil - Comparativo consolidado 2026 x 2027 - Prévia não oficial");pdf.setSubject("Comparação consolidada e memória por produto");pdf.setAuthor("ImportaFácil");pdf.setCreationDate(generatedAt);
 let page:PDFPage,y=0;
 const put=(v:unknown,x:number,top:number,size=9,font:PDFFont=regular,color=DARK,right=false,width=Infinity)=>{
  let t=safe(v),sz=size,w=font.widthOfTextAtSize(t,sz);
  if(w>width)sz=Math.max(6.5,sz*width/w);
  if(font.widthOfTextAtSize(t,sz)>width){while(t.length&&font.widthOfTextAtSize(t+"...",sz)>width)t=t.slice(0,-1);t+="..."}
  if(t)page.drawText(t,{x:right?x-font.widthOfTextAtSize(t,sz):x,y:H-top-sz,size:sz,font,color});
 };
 const rect=(x:number,top:number,w:number,h:number,color=SOFT)=>page.drawRectangle({x,y:H-top-h,width:w,height:h,color});
 const start=(title:string,subtitle:string)=>{page=pdf.addPage([W,H]);put("IMPORTA",M,23,16,bold,DARK);put("FÁCIL",M+bold.widthOfTextAtSize("IMPORTA",16)+3,23,16,bold,BLUE);put("REFORMA TRIBUTÁRIA",W-M,25,9,bold,DARK,true);put("PRÉVIA NÃO OFICIAL",W-M,38,8,bold,BLUE,true);rect(M,52,C,1.6,BLUE);put(title,M,68,23,bold,DARK,false,C);put(subtitle,M,101,9.3,regular,MUTED,false,C);y=125};
 const section=(label:string)=>{rect(M,y,C,20);rect(M,y,3,20,BLUE);put(label,M+9,y+5,10,bold);y+=26};
 const line=(v:string,size=9)=>{let a="";for(const word of safe(v).split(" ")){const next=a?a+" "+word:word;if(a&&regular.widthOfTextAtSize(next,size)>C){put(a,M,y,size,regular,MUTED);y+=12;a=word}else a=next;}if(a){put(a,M,y,size,regular,MUTED);y+=14}};
 const table=(header:string[],widths:number[],rows:string[][],highlight:number[]=[],height=21)=>{
  let x=M;rect(M,y,C,height,DARK);header.forEach((s,i)=>{put(s,i===0?x+7:x+widths[i]-7,y+5,8.2,bold,WHITE,i!==0,widths[i]-14);x+=widths[i]});y+=height;
  rows.forEach((row,i)=>{rect(M,y,C,height,highlight.includes(i)?SOFT:i%2===0?ALT:WHITE);let x=M;row.forEach((s,j)=>{put(s,j===0?x+7:x+widths[j]-7,y+5,8.5,highlight.includes(i)?bold:regular,DARK,j!==0,widths[j]-14);x+=widths[j]});y+=height;});y+=13;
 };
 const check=()=>{if(y>778)throw new Error("Limite de página do resumo excedido.")};
 start("Comparativo consolidado | 2026 x 2027",r.items.length+" produtos • Valores em reais • Cenários de exercícios independentes");
 const cards=[["Variação desembolso",money(r.delta.grossBrl)],["Variação custo líquido",money(r.delta.netBrl)],["Variação total da venda",money(r.delta.saleBrl)]];
 const cardW=(C-16)/3;cards.forEach(([label,value],i)=>{const x=M+i*(cardW+8);rect(x,y,cardW,61);rect(x,y,cardW,3,BLUE);put(label,x+8,y+11,9,bold,DARK,false,cardW-16);put(value,x+8,y+29,16,bold,BLUE,false,cardW-16)});y+=74;
 line("Variação do faturamento: "+r.delta.salePercent.toLocaleString("pt-BR",{maximumFractionDigits:2})+"% (2027 menos 2026).",10);
 section("Consolidado financeiro da operação");
 table(["Indicador","2026","2027","Diferença"],[206,109,109,C-424],r.rows.map(([l,a,b])=>[l,money(a),money(b),money(b-a)]),[2,10],23);
 section("Premissas do rateio e conciliação");
 line("Despesas comuns fora da base de 2027: "+money(r.sharedBrl)+" • "+(r.allocationMode==="manual"?"Rateio manual":"Rateio proporcional ao valor aduaneiro"),8.8);
 line("Custo 2026: itens conciliados ao desembolso e aos créditos do resultado V2; diferença de centavo no líquido pode decorrer do arredondamento.",8);
 line("O consolidado não soma quantidades de produtos distintos nem gera preço médio unitário.",8.4);
 line("Memórias individuais a seguir: bases, alíquotas, créditos, despesas e faturamento de cada produto.",8.4);
 line("Prévia hipotética; não é NF-e, cálculo oficial, homologação tributária ou saldo fiscal.",8.4);check();
 const summaryCount=Math.ceil(r.items.length/5);
 for(let part=0;part<summaryCount;part++){
  start("Detalhamento por produto", "Rateio e resultados econômicos • grupo "+(part+1)+" de "+summaryCount);
  const chunk=r.items.slice(part*5,part*5+5);
  for(const [j,item] of chunk.entries()){
   const i=part*5+j,a=item.result;
   rect(M,y,C,24);rect(M,y,3,24,BLUE);
   put("Item "+(i+1)+" | "+a.source.ncm+" | "+a.source.name,M+8,y+6,9.5,bold,DARK,false,C-16);y+=28;
   put("Quantidade: "+a.source.quantity.toLocaleString("pt-BR",{maximumFractionDigits:8})+" | Diretas 2027: "+money(item.directBrl)+" | Rateio comum: "+money(item.sharedBrl),M+6,y,8.4,regular,MUTED,false,C-12);y+=14;
   const labels=["Custo líquido","Venda total","Venda por unidade"];
   const values=[[a.source.netBrl,a.cost2027.netBrl],[a.sale2026.commercialTotalBrl,a.sale2027.commercialTotalBrl],[a.sale2026.commercialTotalBrl/a.source.quantity,a.sale2027.commercialTotalBrl/a.source.quantity]];
   // compact blocks, fixed height for five items on a page, keeping the report legible
   rect(M,y,C,16,DARK);put("Indicador",M+7,y+3,8,bold,WHITE);put("2026",M+326,y+3,8,bold,WHITE,true);put("2027",W-M-7,y+3,8,bold,WHITE,true);y+=16;
   values.forEach(([a,b],k)=>{rect(M,y,C,14.5,k===1?SOFT:k%2===0?ALT:WHITE);put(labels[k],M+7,y+2.5,8.2,k===1?bold:regular);put(money(a),M+326,y+2.5,8.2,k===1?bold:regular,DARK,true,150);put(money(b),W-M-7,y+2.5,8.2,k===1?bold:regular,DARK,true,150);y+=14.5});y+=8;
  }check();
 }
 const labels=Array.from({length:pdf.getPageCount()},()=> "Resumo consolidado");
 for(const [i,item] of r.items.entries()){
  const details=await PDFDocument.load(await buildOperationComparisonPdf(item.result.source,item.premises,generatedAt,{suppressPageLabels:true}));
  const pages=await pdf.copyPages(details,details.getPageIndices());
  pages.forEach((p,j)=>{pdf.addPage(p);labels.push("Item "+(i+1)+" de "+r.items.length+" | memória "+(j+1)+" de "+pages.length)});
 }
 const count=pdf.getPageCount(),dateLabel=generatedAt.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
 pdf.getPages().forEach((p,i)=>{
  page=p;
  if(i<1+summaryCount){rect(M,785,C,22);put("Estimativa não homologada • Não é NF-e nem cálculo oficial de 2027.",M+8,791,7.8,bold,DARK);}
  // Unified page numbering; copied item page labels are suppressed.
  put("ImportaFácil | "+labels[i]+" | "+dateLabel,M,820,7,regular,MUTED,false,C-95);put("Página "+(i+1)+" de "+count,W-M,820,7,regular,MUTED,true);
 });
 return pdf.save();
}
export async function downloadMultiOperationComparisonPdf(source:MultiComparisonSource,input:MultiComparisonInput){
 const bytes=await buildMultiOperationComparisonPdf(source,input);
 const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:"application/pdf"}));const a=document.createElement("a");a.href=url;a.download="ImportaFacil_Comparativo_Consolidado_2026_2027_Previa.pdf";
 try{document.body.appendChild(a);a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
