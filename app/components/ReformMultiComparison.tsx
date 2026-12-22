"use client";
import {useRef,useState,type ReactNode} from "react";
import {REFORM_2027_BASE_FIELDS,REFORM_2027_SOURCES} from "../../lib/reform-2027-import-preview";
import {SALE_UFS} from "../../lib/reform-2027-sale-preview";
import {allocateMultiExpenses,calculateMultiOperationComparison,emptyMultiComparison,type MultiComparisonInput,type MultiComparisonSource} from "../../lib/reform-multi-comparison";
import type {OperationComparisonInput} from "../../lib/reform-operation-comparison";
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12};
const blue={background:"#eef4ff",border:"1px solid #c8d7ff",borderRadius:12,padding:16,color:"#0b1530"};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function Field({label,value,onChange,date=false,plain=false}:{label:string;value:string;onChange:(v:string)=>void;date?:boolean;plain?:boolean}){return <label><span>{label}</span><input aria-label={label} type={date?"date":"text"} inputMode={date||plain?undefined:"decimal"} value={value} placeholder={date||plain?undefined:"0,00"} onChange={e=>onChange(e.target.value)}/></label>}
function Confirm({label,checked,onChange,children}:{label:string;checked:boolean;onChange:(b:boolean)=>void;children:ReactNode}){return <label style={{...blue,display:"flex",gap:10,alignItems:"flex-start",marginTop:12,fontSize:13,lineHeight:1.5}}><input aria-label={label} type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:3}} checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{children}</span></label>}
export default function ReformMultiComparison({source,onClose}:{source:MultiComparisonSource;onClose:()=>void}){
 const [input,setInput]=useState(()=>emptyMultiComparison(source));
 const [active,setActive]=useState(0),[submitted,setSubmitted]=useState(false),[generating,setGenerating]=useState(false),[error,setError]=useState("");
 const inFlight=useRef(false);
 const invalidate=()=>{setSubmitted(false);setError("")};
 const edit=<K extends keyof Omit<MultiComparisonInput,"items">,>(k:K,v:MultiComparisonInput[K])=>{setInput(old=>({...old,[k]:v,...(k==="confirmed"?{}:{confirmed:false,items:old.items.map(i=>({...i,confirmed:false}))})}));invalidate()};
 const item=input.items[active],s=source.items[active].source,p=item.premises;
 const changeItem=(next:typeof item,affectsAllocation=false)=>{setInput(old=>({...old,confirmed:affectsAllocation?false:old.confirmed,items:old.items.map((i,j)=>j===active?next:affectsAllocation?{...i,confirmed:false}:i)}));invalidate()};
 const editItem=<K extends keyof OperationComparisonInput,>(key:K,value:OperationComparisonInput[K],affectsAllocation=false)=>changeItem({...item,confirmed:false,premises:{...p,[key]:value}},affectsAllocation);
 const allocation=allocateMultiExpenses(source,input);
 const result=submitted?calculateMultiOperationComparison(source,input):null;
 async function download(){
  if(inFlight.current||result?.status!=="preview")return;
  inFlight.current=true;setGenerating(true);setError("");
  try{const {downloadMultiOperationComparisonPdf}=await import("../../lib/reform-multi-comparison-pdf");await downloadMultiOperationComparisonPdf(source,input)}
  catch{setError("Não foi possível gerar o PDF consolidado. Tente novamente.")}
  finally{inFlight.current=false;setGenerating(false)}
 }
 return <section className="card" aria-labelledby="multi-comparison-title" style={{marginBottom:18}}>
  <button type="button" className="secondaryBtn" disabled={generating} onClick={onClose}>Voltar ao resultado de 2026</button>
  <h2 id="multi-comparison-title" style={{marginTop:18}}>Comparativo integrado · {source.items.length} itens · 2026 × 2027</h2>
  <p>Dois cenários independentes, com a mesma mercadoria e quantidade de cada produto. O custo de 2026 vem da simulação recém-calculada, conciliado ao centavo. A prévia de 2027 exige premissas próprias por item. Não é simulação oficial de 2027.</p>
  <div style={{...blue,...grid}}>{[["Desembolso 2026",source.grossBrl],["Créditos 2026",source.creditBrl],["Custo líquido 2026",source.netBrl]].map(([l,n])=><div key={l}><small>{l}</small><h3>{money(Number(n))}</h3></div>)}</div>
  <form noValidate onSubmit={e=>{e.preventDefault();setSubmitted(true);setError("")}}>
  <fieldset disabled={generating} style={{border:0,padding:0,margin:0,minWidth:0}}>
   <h3 style={{marginTop:22}}>1. Premissas comuns da operação</h3>
   <div className="fields" style={grid}>
    {([["Liberação da importação 2026","release2026"],["Data da venda 2026","saleDate2026"],["Registro da importação 2027","registration2027"],["Liberação da importação 2027","release2027"],["Data da venda 2027","saleDate2027"]] as const).map(([l,k])=><Field key={k} label={l} date value={input[k]} onChange={v=>edit(k,v)}/>)}
    <label><span>Modalidade comum</span><select aria-label="Modalidade comum" value={input.modality} onChange={e=>edit("modality",e.target.value as MultiComparisonInput["modality"])}><option value="">Selecione</option><option value="own_resale">Revenda própria</option><option value="encomenda_resale">Revenda própria por encomenda</option></select></label>
    {([["UF vendedor","sourceUf"],["UF comprador","destinationUf"]] as const).map(([l,k])=><label key={k}><span>{l} (ambos os anos)</span><select aria-label={l} value={input[k]} onChange={e=>edit(k,e.target.value)}><option value="">Selecione</option>{SALE_UFS.map(uf=><option key={uf}>{uf}</option>)}</select></label>)}
    <Field label="Despesas operacionais comuns 2027 fora da base (R$)" value={input.sharedOutsideExpenses} onChange={v=>edit("sharedOutsideExpenses",v)}/>
    <label><span>Critério de rateio das despesas comuns</span><select aria-label="Critério de rateio" value={input.allocationMode} onChange={e=>edit("allocationMode",e.target.value as MultiComparisonInput["allocationMode"])}><option value="">Selecione</option><option value="customs_value">Proporcional ao valor aduaneiro 2027</option><option value="manual">Valores manuais por produto</option></select></label>
   </div>
   <p style={{fontSize:13}}>Rateio somente de despesas operacionais comuns fora da base de CBS/IBS. Informe o valor aduaneiro de cada produto com frete/seguro já apropriados; II, Siscomex, AFRMM e demais componentes legais devem ser informados e validados por produto. Não inclua a mesma despesa duas vezes. Valores de 2026 não são rateados novamente.</p>
   {allocation.status==="allocated"&&<div style={{...blue,marginTop:10}} data-multi-allocation>Rateio conciliado: <strong>{money(allocation.total/100)}</strong> em {source.items.length} produtos. A soma dos valores distribuídos é exatamente igual ao total informado.</div>}
   <h3 style={{marginTop:22}}>2. Premissas individuais</h3>
   <label><span>Produto em edição ({active+1} de {source.items.length})</span><select aria-label="Produto em edição" value={String(active)} onChange={e=>setActive(Number(e.target.value))}>{source.items.map((row,i)=><option key={row.id} value={i}>{i+1}. {row.source.name} · {row.source.ncm} {input.items[i].confirmed?"— confirmado":"— a validar"}</option>)}</select></label>
   <div style={{...blue,marginTop:12}}><strong>{s.name} · NCM {s.ncm}</strong><p style={{fontSize:13}}>Quantidade: {s.quantity.toLocaleString("pt-BR")} · Origem: {s.origin} · Custo bruto 2026: {money(s.grossBrl)} · Créditos: {money(s.creditBrl)} · Custo líquido: {money(s.netBrl)}</p></div>
   <h4 style={{marginTop:16}}>Nacionalização 2027</h4>
   <div className="fields" style={grid}>
    {REFORM_2027_BASE_FIELDS.map(f=><Field key={f.key} label={f.label+" 2027 (R$)"} value={p.import2027.amounts[f.key]} onChange={v=>editItem("import2027",{...p.import2027,amounts:{...p.import2027.amounts,[f.key]:v}},f.key==="customsValue"&&input.allocationMode==="customs_value")}/>)}
    <Field label="IPI da importação 2027 (R$)" value={p.ipi} onChange={v=>editItem("ipi",v)}/>
    <Field label="ICMS da importação 2027 (R$)" value={p.icms} onChange={v=>editItem("icms",v)}/>
    <Field label="Despesas diretas fora da base 2027 (R$)" value={p.outsideExpenses} onChange={v=>editItem("outsideExpenses",v)}/>
    {input.allocationMode==="manual"&&<Field label="Parcela manual das despesas comuns (R$)" value={item.manualShared} onChange={v=>changeItem({...item,manualShared:v,confirmed:false},true)}/>}
    {(["icms","ipi","cbs","ibs"] as const).map(k=><Field key={k} label={"Crédito de "+k.toUpperCase()+" 2027 (R$)"} value={p.credits[k]} onChange={v=>editItem("credits",{...p.credits,[k]:v})}/>)}
   </div>
   <p style={{fontSize:13}}>Despesas comuns atribuídas ao produto: <strong>{allocation.status==="allocated"?money(allocation.parts[active]/100):"A validar"}</strong>. Créditos limitados aos respectivos tributos. Não inclua créditos de exercícios anteriores.</p>
   <h4>Formação do preço de venda por produto</h4>
   <div className="fields" style={grid}>
    <Field label="Margem comercial do produto (%)" value={p.targetMargin} onChange={v=>editItem("targetMargin",v)}/>
    {([["ICMS de saída 2026 (%)","icmsRate"],["IPI de saída 2026 (%)","ipiRate"],["PIS de saída 2026 (%)","pisRate"],["Cofins de saída 2026 (%)","cofinsRate"]] as const).map(([l,k])=><Field key={k} label={l} value={p.sale2026[k]} onChange={v=>editItem("sale2026",{...p.sale2026,[k]:v})}/>)}
    <Field label="ICMS de saída 2027 (%)" value={p.rateOutput?.icmsRate??""} onChange={v=>editItem("rateOutput",{...p.rateOutput,icmsRate:v})}/>
    <Field label="IPI de saída 2027 (%)" value={p.rateOutput?.ipiRate??""} onChange={v=>editItem("rateOutput",{...p.rateOutput,ipiRate:v})}/>
    <label><span>CBS/IBS na base do ICMS 2027</span><select aria-label="CBS/IBS na base do ICMS 2027" value={p.rateOutput.icmsConsumptionTreatment} onChange={e=>editItem("rateOutput",{...p.rateOutput,icmsConsumptionTreatment:e.target.value as typeof p.rateOutput.icmsConsumptionTreatment})}><option value="">Selecione</option><option value="include">Incluir</option><option value="exclude">Excluir</option></select></label>
    <Field label="Referência fiscal da saída 2027" plain value={p.rateOutput.legalReference} onChange={v=>editItem("rateOutput",{...p.rateOutput,legalReference:v})}/>
   </div>
   <Confirm label="Confirmar premissas deste produto" checked={item.confirmed} onChange={v=>changeItem({...item,confirmed:v})}>Confirmei a tributação integral de CBS/IBS (cClassTrib 000001), os componentes da base do art. 69, IPI/ICMS, despesas, créditos recuperáveis e alíquotas de venda de ambos os anos, com a margem acima aplicada à base comercial sem tributos. Validei a dispensa de CBS/IBS de 2026 conforme art. 348, exclusão de IPI e ICMS destacado da base de PIS/Cofins, exclusão do IPI da base de ICMS, composição da base do art. 12 e tratamento de CBS/IBS no ICMS 2027 na referência informada. Sem dupla contagem; zero apenas se validado.</Confirm>
   <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:10}}><button type="button" className="secondaryBtn" disabled={active===0} onClick={()=>setActive(v=>v-1)}>Produto anterior</button><button type="button" className="secondaryBtn" disabled={active===source.items.length-1} onClick={()=>setActive(v=>v+1)}>Próximo produto</button><span style={{alignSelf:"center",fontSize:13}}>{input.items.filter(r=>r.confirmed).length} de {source.items.length} confirmados</span></div>
   <h3 style={{marginTop:22}}>3. Validar e consolidar</h3>
   <Confirm label="Confirmar operação e rateio" checked={input.confirmed} onChange={v=>edit("confirmed",v)}>Confirmei a mesma quantidade/NCM de cada produto, origem, modalidade, UFs e regime regular; registro, liberação e venda em cada exercício, sem transição. Validei os valores de origem de 2026, despesas comuns e o critério de rateio, sem duplicidade. Venda B2B ordinária para revenda/industrialização, sem regimes especiais de saída, IS, ST, DIFAL, FCP, antecipação ou reembolso segregado. As premissas de 2027 são estimativas e não homologação fiscal.</Confirm>
   <button type="submit" className="primary" style={{marginTop:16}}>Calcular comparativo consolidado</button>
  </fieldset></form>
  {result&&result.status!=="preview"&&<div role="alert" style={{...blue,marginTop:16}}><strong>Comparativo consolidado não calculado</strong><ul>{result.issues.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
  {result?.status==="preview"&&<div data-multi-comparison-result aria-live="polite" style={{...blue,marginTop:20}}>
   <h3>Consolidado econômico e faturamento</h3>
   <p data-multi-comparison-delta={result.delta.saleBrl}>Variação total da venda: <strong>{money(result.delta.saleBrl)} ({result.delta.salePercent.toLocaleString("pt-BR",{maximumFractionDigits:2})}%)</strong></p>
   <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:560,fontSize:13}}><thead><tr style={{background:"#173d98",color:"white"}}>{["Valores totais","2026","2027","Diferença"].map((v,i)=><th key={v} style={{padding:10,textAlign:i===0?"left":"right"}}>{v}</th>)}</tr></thead><tbody>{result.rows.map(([l,a,b],i)=><tr key={l} style={{background:i%2?"#f8faff":"#fff",borderBottom:"1px solid #c8d7ff"}}><th style={{textAlign:"left",padding:9}}>{l}</th>{[a,b,b-a].map((v,j)=><td key={j} style={{textAlign:"right",padding:9,whiteSpace:"nowrap"}}>{money(v)}</td>)}</tr>)}</tbody></table></div>
   <h3 style={{marginTop:20}}>Detalhamento por produto</h3>
   {result.items.map(({id,result:r,sharedBrl,directBrl},i)=><details key={id} style={{background:"white",border:"1px solid #c8d7ff",borderRadius:8,padding:12,marginTop:8}}><summary style={{cursor:"pointer",fontWeight:600}}>{i+1}. {r.source.name} · {r.source.ncm} — Venda {money(r.sale2027.commercialTotalBrl)} em 2027</summary><p>Rateio 2027: {money(sharedBrl)} · Despesas diretas: {money(directBrl)}.</p><div style={{overflowX:"auto"}}><table style={{width:"100%",fontSize:13}}><thead><tr><th>Indicador</th><th>2026</th><th>2027</th></tr></thead><tbody>{[["Desembolso",r.source.grossBrl,r.cost2027.grossBrl],["Créditos",r.source.creditBrl,r.cost2027.creditsBrl],["Custo líquido",r.source.netBrl,r.cost2027.netBrl],["Custo líquido por unidade",r.source.netBrl/r.source.quantity,r.cost2027.netBrl/r.source.quantity],["Venda total",r.sale2026.commercialTotalBrl,r.sale2027.commercialTotalBrl],["Venda por unidade",r.sale2026.commercialTotalBrl/r.source.quantity,r.sale2027.commercialTotalBrl/r.source.quantity]].map(([l,a,b])=><tr key={l}><td>{l}</td><td style={{textAlign:"right"}}>{money(Number(a))}</td><td style={{textAlign:"right"}}>{money(Number(b))}</td></tr>)}</tbody></table></div></details>)}
   <p style={{fontSize:13}}>Consolidação dos valores individuais ao centavo; sem preço unitário agregado para produtos diferentes. O líquido de 2026 pode diferir até R$ 0,01 do arredondamento isolado original. Estimativa não oficial, sem créditos de saída, IRPJ/CSLL e despesas não informadas. Sem histórico oficial.</p>
   <button type="button" className="primary" disabled={generating} aria-busy={generating} onClick={download}>{generating?"Gerando PDF consolidado...":"Baixar PDF comparativo consolidado"}</button>{error&&<p role="alert">{error}</p>}
  </div>}
  <p style={{fontSize:12,marginTop:16}}>Referência do motor: <a href={REFORM_2027_SOURCES.law} target="_blank" rel="noreferrer">LC 214/2025</a>. O documento não determina a tributação aplicável automaticamente.</p>
 </section>;
}
