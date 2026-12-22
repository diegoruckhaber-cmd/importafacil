"use client";
import {useRef,useState,type ReactNode} from "react";
import {REFORM_2027_BASE_FIELDS,REFORM_2027_SOURCES} from "../../lib/reform-2027-import-preview";
import {SALE_UFS,SALE_2027_SOURCES} from "../../lib/reform-2027-sale-preview";
import {calculateOperationComparison,emptyOperationComparison,operationComparisonRows,type ComparisonSource,type OperationComparisonInput} from "../../lib/reform-operation-comparison";
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12};
const blue={background:"#eef4ff",border:"1px solid #c8d7ff",borderRadius:12,padding:16,color:"#0b1530"};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const pct=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:2,minimumFractionDigits:2})+"%";
function Field({label,value,onChange,date=false,plain=false}:{label:string;value:string;onChange:(v:string)=>void;date?:boolean;plain?:boolean}){return <label><span>{label}</span><input aria-label={label} type={date?"date":"text"} inputMode={date||plain?undefined:"decimal"} value={value} placeholder={date||plain?undefined:"0,00"} onChange={e=>onChange(e.target.value)}/></label>}
function Confirm({label,checked,onChange,children}:{label:string;checked:boolean;onChange:(b:boolean)=>void;children:ReactNode}){return <label style={{...blue,display:"flex",gap:10,alignItems:"flex-start",marginTop:12,fontSize:13,lineHeight:1.5}}><input aria-label={label} type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:3}} checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{children}</span></label>}
export default function ReformOperationComparison({source,onClose}:{source:ComparisonSource;onClose:()=>void}){
 const [input,setInput]=useState(()=>emptyOperationComparison(source));
 const [submitted,setSubmitted]=useState(false);
 const [pdfGenerating,setPdfGenerating]=useState(false);
 const [pdfError,setPdfError]=useState("");
 const pdfInFlight=useRef(false);
 const downloadPdf=async()=>{
  if(pdfInFlight.current||!submitted||calculateOperationComparison(source,input).status!=="preview")return;
  pdfInFlight.current=true;setPdfGenerating(true);setPdfError("");
  try{const {downloadOperationComparisonPdf}=await import("../../lib/reform-operation-comparison-pdf");await downloadOperationComparisonPdf(source,input);}
  catch{setPdfError("Não foi possível gerar o PDF comparativo. Tente novamente.");}
  finally{pdfInFlight.current=false;setPdfGenerating(false);}
 };

 const edit=<K extends keyof OperationComparisonInput,>(k:K,v:OperationComparisonInput[K])=>{
  setInput(old=>({...old,[k]:v,...(["release2026","modality"].includes(k)?{confirmed:false}:{}),...(["import2027","ipi","icms","outsideExpenses","credits"].includes(k)?{costConfirmed:false}:{}),...(k==="targetMargin"||k==="release2026"||k==="modality"||k==="import2027"||k==="ipi"||k==="icms"||k==="outsideExpenses"||k==="credits"||k==="confirmed"||k==="costConfirmed"?{sale2026:{...old.sale2026,confirmed:false}}:{}),...(k!=="outputConfirmed"?{outputConfirmed:false}:{})}));setSubmitted(false);setPdfError("");
 };
 const editImport=<K extends keyof OperationComparisonInput["import2027"],>(k:K,v:OperationComparisonInput["import2027"][K])=>edit("import2027",{...input.import2027,[k]:v,...(k==="registrationDate"||k==="releaseDate"?{classificationConfirmed:false}:{})});
 const edit26=<K extends keyof OperationComparisonInput["sale2026"],>(k:K,v:OperationComparisonInput["sale2026"][K])=>edit("sale2026",{...input.sale2026,[k]:v,...(k!=="confirmed"?{confirmed:false}:{})});
 const edit27=<K extends keyof OperationComparisonInput["rateOutput"],>(k:K,v:OperationComparisonInput["rateOutput"][K])=>edit("rateOutput",{...input.rateOutput,[k]:v,...(k!=="ordinaryB2BConfirmed"?{ordinaryB2BConfirmed:false}:{})});
 const r=submitted?calculateOperationComparison(source,input):null;
 const rows=r?.status==="preview"?operationComparisonRows(r):[];
 return <section className="card" aria-labelledby="operation-comparison-heading" style={{marginBottom:18}}>
  <button type="button" className="secondaryBtn" disabled={pdfGenerating} onClick={onClose}>Voltar ao resultado de 2026</button>
  <h2 id="operation-comparison-heading" style={{marginTop:18}}>Comparativo integrado de importação e venda · 2026 × 2027</h2>
  <p>Dois cenários hipotéticos independentes, com o mesmo lote e margem comercial. O custo de 2026 vem do resultado recém-calculado; os valores de 2027 são estimativas informadas e validadas por você. Não é cálculo oficial, comparação histórica ou operação de virada de exercício.</p>
  <div style={blue}>
   <strong>{source.name} · NCM {source.ncm}</strong><p style={{fontSize:13}}>Quantidade: {source.quantity.toLocaleString("pt-BR")} · Origem: {source.origin} · UF da importação: {source.uf} · Regime: {source.regime} · Registro: {source.registrationDate}</p>
   <div style={grid}>{[["Desembolso 2026",source.grossBrl],["Créditos 2026",source.creditBrl],["Custo líquido 2026",source.netBrl]].map(([l,n])=><div key={l}><small>{l}</small><h3>{money(Number(n))}</h3></div>)}</div>
  </div>
  <form noValidate onSubmit={e=>{e.preventDefault();setSubmitted(true);setPdfError("")}}>
   <fieldset disabled={pdfGenerating} style={{border:0,padding:0,margin:0,minWidth:0}}>
   <h3 style={{marginTop:22}}>1. Operações comparáveis</h3>
   <div className="fields" style={grid}>
    <Field label="Liberação da importação 2026" date value={input.release2026} onChange={v=>edit("release2026",v)}/>
    <Field label="Data da venda 2026" date value={input.sale2026.referenceDate} onChange={v=>edit26("referenceDate",v)}/>
    <Field label="Registro da importação 2027" date value={input.import2027.registrationDate} onChange={v=>editImport("registrationDate",v)}/>
    <Field label="Liberação da importação 2027" date value={input.import2027.releaseDate} onChange={v=>editImport("releaseDate",v)}/>
    <Field label="Data da venda 2027" date value={input.supply2027} onChange={v=>edit("supply2027",v)}/>
    <label><span>Modalidade comum</span><select aria-label="Modalidade comum" value={input.modality} onChange={e=>edit("modality",e.target.value as OperationComparisonInput["modality"])}><option value="">Selecione</option><option value="own_resale">Revenda própria</option><option value="encomenda_resale">Revenda própria por encomenda</option></select></label>
   </div>
   <Confirm label="Confirmar operações comparáveis" checked={input.confirmed} onChange={v=>edit("confirmed",v)}>Confirmei a mesma mercadoria, quantidade, origem, modalidade, UFs da operação comparável e regime regular. Revisei os créditos e custos do simulador de 2026. Ambas são vendas B2B ordinárias para revenda/industrialização, sem regimes especiais na saída, IS, ST, DIFAL, FCP, antecipação ou reembolsos. A venda ocorre após a liberação no mesmo exercício.</Confirm>
   <h3 style={{marginTop:22}}>2. Nacionalização 2027: base de CBS/IBS e custo</h3>
   <p style={{fontSize:13}}>Informe valores do lote em reais, com as premissas próprias de 2027. Zero somente quando confirmado. Não inclua IPI, ICMS, ISS nem despesas operacionais nessa base do art. 69. Não repita componentes nos demais campos.</p>
   <div className="fields" style={grid}>{REFORM_2027_BASE_FIELDS.map(f=><Field key={f.key} label={f.label+" 2027 (R$)"} value={input.import2027.amounts[f.key]} onChange={v=>editImport("amounts",{...input.import2027.amounts,[f.key]:v})}/>)}</div>
   <Confirm label="Confirmar tributação integral 2027" checked={input.import2027.classificationConfirmed} onChange={v=>editImport("classificationConfirmed",v)}>Tratamento integral CBS/IBS (cClassTrib 000001) confirmado para o item em 2027. As taxas de referência da prévia são CBS 10,4% e IBS 0,1%; não são determinação automática da NCM.</Confirm>
   <div className="fields" style={{...grid,marginTop:16}}>
    <Field label="IPI da importação 2027 (R$)" value={input.ipi} onChange={v=>edit("ipi",v)}/>
    <Field label="ICMS da importação 2027 (R$)" value={input.icms} onChange={v=>edit("icms",v)}/>
    <Field label="Despesas fora da base 2027 (R$)" value={input.outsideExpenses} onChange={v=>edit("outsideExpenses",v)}/>
    {(["icms","ipi","cbs","ibs"] as const).map(k=><Field key={k} label={"Crédito de "+k.toUpperCase()+" 2027 (R$)"} value={input.credits[k]} onChange={v=>edit("credits",{...input.credits,[k]:v})}/>)}
   </div>
   <Confirm label="Confirmar custo e créditos 2027" checked={input.costConfirmed} onChange={v=>edit("costConfirmed",v)}>Confirmei a apuração independente de IPI, ICMS, despesas e demais componentes do custo, sem duplicidade. Os créditos informados são recuperáveis e atribuíveis a este lote pela mesma empresa, limitados ao tributo importado. Não foram incluídos créditos anteriores de PIS/Cofins, presumidos ou de transição.</Confirm>
   <h3 style={{marginTop:22}}>3. Formação das duas vendas</h3>
   <div className="fields" style={grid}>
    <Field label="Margem comercial comum (%)" value={input.targetMargin} onChange={v=>edit("targetMargin",v)}/>
    {([["ICMS de saída 2026 (%)","icmsRate"],["IPI de saída 2026 (%)","ipiRate"],["PIS de saída 2026 (%)","pisRate"],["Cofins de saída 2026 (%)","cofinsRate"]] as const).map(([label,k])=><Field key={k} label={label} value={input.sale2026[k]} onChange={v=>edit26(k,v)}/>)}
   </div>
   <Confirm label="Confirmar premissas de venda 2026" checked={input.sale2026.confirmed} onChange={v=>edit26("confirmed",v)}>Validei alíquotas e bases de 2026, IPI fora da base de ICMS, ICMS destacado e IPI excluídos da base PIS/Cofins, e dispensa de recolhimento de IBS/CBS do art. 348. A margem incide sobre a base comercial sem tributos da venda, não sobre o faturamento bruto.</Confirm>
   <div className="fields" style={{...grid,marginTop:16}}>
    {([["UF vendedor","sourceUf"],["UF comprador","destinationUf"]] as const).map(([label,k])=><label key={k}><span>{label} (ambos os anos)</span><select aria-label={label} value={input.rateOutput[k]} onChange={e=>edit27(k,e.target.value)}><option value="">Selecione</option>{SALE_UFS.map(uf=><option key={uf}>{uf}</option>)}</select></label>)}
    <Field label="ICMS de saída 2027 (%)" value={input.rateOutput.icmsRate} onChange={v=>edit27("icmsRate",v)}/>
    <Field label="IPI de saída 2027 (%)" value={input.rateOutput.ipiRate} onChange={v=>edit27("ipiRate",v)}/>
    <label><span>CBS/IBS na base do ICMS 2027</span><select aria-label="CBS/IBS na base do ICMS 2027" value={input.rateOutput.icmsConsumptionTreatment} onChange={e=>edit27("icmsConsumptionTreatment",e.target.value as OperationComparisonInput["rateOutput"]["icmsConsumptionTreatment"])}><option value="">A validar — selecione</option><option value="include">Incluir</option><option value="exclude">Excluir</option></select></label>
    <Field label="Referência fiscal da saída 2027" plain value={input.rateOutput.legalReference} onChange={v=>edit27("legalReference",v)}/>
   </div>
   <Confirm label="Confirmar operação B2B e alíquotas 2027" checked={input.rateOutput.ordinaryB2BConfirmed} onChange={v=>edit27("ordinaryB2BConfirmed",v)}>Confirmei as alíquotas, UFs e bases da venda B2B, IPI excluído da base do ICMS, e tratamento de CBS/IBS no ICMS conforme orientação fiscal aplicável. Nenhuma alíquota de IPI ou interpretação estadual foi presumida.</Confirm>
   <Confirm label="Confirmar bases da venda 2027" checked={input.outputConfirmed} onChange={v=>edit("outputConfirmed",v)}>Confirmei a composição da base do art. 12, incluindo os valores tributáveis aplicáveis, exclusão de ICMS/IPI/CBS/IBS e inexistência de dupla contagem ou valores segregados não informados.</Confirm>
   <button type="submit" className="primary" style={{marginTop:16}}>Calcular comparativo integrado</button>
   </fieldset>
  </form>
  {r&&r.status!=="preview"&&<div role="alert" style={{...blue,marginTop:16}}><strong>Comparativo não calculado</strong><ul>{r.issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
  {r?.status==="preview"&&<div data-operation-comparison-result style={{...blue,marginTop:20}} aria-live="polite">
    <h3>Resultado estimado dos dois cenários</h3>
    <div style={grid}>{[["Variação do custo líquido",r.delta.netBrl],["Variação do faturamento",r.delta.priceBrl]].map(([label,value])=><div key={label}><small>{label}</small><h3>{money(Number(value))}</h3></div>)}</div>
    <p data-operation-comparison-price-delta={r.delta.priceBrl}>Variação do preço total 2027 vs. 2026: <strong>{pct(r.delta.pricePercent)}</strong></p>
    <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13,minWidth:560}}><thead><tr style={{background:"#173d98",color:"white"}}>{["Valores do lote","2026","2027","Diferença"].map((v,i)=><th key={v} style={{padding:10,textAlign:i===0?"left":"right"}}>{v}</th>)}</tr></thead><tbody>{rows.map(([label,a,b],i)=><tr key={label} style={{borderBottom:"1px solid #c8d7ff",background:i%2?"#f8faff":"#fff"}}><th style={{padding:9,textAlign:"left"}}>{label}</th>{[a,b,b-a].map((n,j)=><td key={j} style={{padding:9,textAlign:"right",whiteSpace:"nowrap"}}>{money(n)}</td>)}</tr>)}</tbody></table></div>
    <p>Importação 2027 · Base CBS/IBS: {money(r.import2027.baseBrl)}; CBS {money(r.import2027.cbsBrl)}; IBS {money(r.import2027.ibsBrl)}. IPI e ICMS informados: {money(r.cost2027.ipiBrl)} e {money(r.cost2027.icmsBrl)}. Despesas fora da base: {money(r.cost2027.outsideBrl)}.</p>
    <p style={{fontSize:13}}>Estimativa comercial não oficial, antes dos créditos da saída, IRPJ/CSLL e demais despesas não informadas. Créditos representam recuperabilidade estimada, não saldo disponível. Sem salvamento no histórico oficial ou emissão fiscal. O PDF comparativo é uma prévia separada. Os zeros de PIS/Cofins em 2027 e CBS/IBS em 2026 são específicos ao escopo confirmado.</p>
    <button type="button" className="primary" disabled={pdfGenerating} aria-busy={pdfGenerating} onClick={downloadPdf} style={{marginTop:8}}>{pdfGenerating?"Gerando PDF comparativo...":"Baixar PDF comparativo 2026 × 2027"}</button>
    {pdfError&&<p role="alert">{pdfError}</p>}
  </div>}
  <p style={{fontSize:12,marginTop:16}}>Referências: <a href={REFORM_2027_SOURCES.law} target="_blank" rel="noreferrer">LC 214/2025</a> · <a href={SALE_2027_SOURCES.icms} target="_blank" rel="noreferrer">LC 87/1996</a> · <a href={REFORM_2027_SOURCES.senate} target="_blank" rel="noreferrer">Regras de transição</a>.</p>
 </section>;
}
