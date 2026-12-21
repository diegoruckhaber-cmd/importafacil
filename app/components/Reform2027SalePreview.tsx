"use client";
import {useState,type ReactNode} from "react";
import {calculateSale2027Preview,prepareSale2027CommercialBase,emptySaleCredits,SALE_CREDIT_FIELDS,SALE_2027_SOURCES,type SalePreviewInput} from "../../lib/reform-2027-sale-preview";
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12};
const panel={background:"#f8faff",border:"1px solid #dbe5ff",borderRadius:12,padding:16,color:"#344054"};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function Field({label,value,onChange,date=false}:{label:string;value:string;onChange:(v:string)=>void;date?:boolean}){return <label><span>{label}</span><input aria-label={label} type={date?"date":"text"} inputMode={date?undefined:"decimal"} value={value} placeholder={date?undefined:"0,00"} onChange={e=>onChange(e.target.value)}/></label>}
function Confirm({label,checked,onChange,children}:{label:string;checked:boolean;onChange:(b:boolean)=>void;children:ReactNode}){return <label style={{...panel,display:"flex",gap:10,alignItems:"flex-start",marginTop:14,fontSize:14,lineHeight:1.5}}><input aria-label={label} type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:3}} checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{children}</span></label>}
export default function Reform2027SalePreview(){
 const [input,setInput]=useState<SalePreviewInput>({releaseDate:"",supplyDate:"",ncm:"",modality:"",scopeConfirmed:false,grossCost:"",credits:emptySaleCredits(),costConfirmed:false,pricingMode:"manual",manualBase:"",targetMargin:"",icmsOutput:"",ipiOutput:"",outputConfirmed:false});
 const [submitted,setSubmitted]=useState(false);
 const edit=<K extends keyof SalePreviewInput,>(key:K,value:SalePreviewInput[K])=>{
  setInput(old=>({...old,[key]:value,...(["releaseDate","supplyDate","ncm","modality"].includes(key)?{scopeConfirmed:false,costConfirmed:false}:{}),...(["grossCost","credits"].includes(key)?{costConfirmed:false}:{}),...(key!=="outputConfirmed"?{outputConfirmed:false}:{})}));setSubmitted(false);
 };
 const prepared=prepareSale2027CommercialBase(input);
 const result=submitted?calculateSale2027Preview(input):null;
 return <section className="card" aria-labelledby="sale-2027-heading" style={{marginBottom:18}}>
  <h2 id="sale-2027-heading">Formação de preço de venda · 2027</h2>
  <p>Prévia comercial de um lote de mercadoria importada. Não calcula o custo de importação, o imposto estadual de saída nem a nota fiscal oficial.</p>
  <form noValidate onSubmit={e=>{e.preventDefault();setSubmitted(true)}}>
   <h3>Operação de venda</h3>
   <div className="fields" style={grid}>
    <Field label="Liberação aduaneira do lote" date value={input.releaseDate} onChange={v=>edit("releaseDate",v)}/>
    <Field label="Fornecimento efetivo da venda" date value={input.supplyDate} onChange={v=>edit("supplyDate",v)}/>
    <label><span>NCM da mercadoria</span><input aria-label="NCM da mercadoria" inputMode="numeric" maxLength={8} value={input.ncm} onChange={e=>edit("ncm",e.target.value.replace(/\D/g,"").slice(0,8))}/></label>
    <label><span>Modalidade da venda</span><select aria-label="Modalidade da venda" value={input.modality} onChange={e=>edit("modality",e.target.value as SalePreviewInput["modality"])}><option value="">Selecione</option><option value="own_resale">Revenda própria nacional</option><option value="encomenda_resale">Revenda própria por encomenda</option><option value="other">Conta e ordem / antecipação / outra</option></select></label>
   </div>
   <Confirm label="Confirmar escopo da venda" checked={input.scopeConfirmed} onChange={v=>edit("scopeConfirmed",v)}>Venda nacional distinta da importação, fornecimento efetivo em 2027, contribuinte no regime regular, cClassTrib 000001 confirmado, sem antecipação, regimes especiais de CBS/IBS, partes relacionadas, IS, ICMS-ST, DIFAL, FCP, descontos ou reembolsos segregados. Na encomenda, trata-se da revenda própria da importadora, não do serviço de conta e ordem.</Confirm>
   <h3 style={{marginTop:22}}>Custo e créditos atribuíveis ao lote</h3>
   <p style={{fontSize:13}}>Use valores totais para o mesmo lote. Informe somente créditos legalmente recuperáveis, incluídos no custo bruto e atribuíveis à mesma empresa e mercadoria. Não inclua o saldo global do art. 378, crédito presumido projetado do art. 381 nem valores já abatidos.</p>
   <div className="fields" style={grid}>
    <Field label="Custo bruto informado (R$)" value={input.grossCost} onChange={v=>edit("grossCost",v)}/>
    {SALE_CREDIT_FIELDS.map(f=><Field key={f.key} label={f.label} value={input.credits[f.key]} onChange={v=>edit("credits",{...input.credits,[f.key]:v})}/>)}
   </div>
   <Confirm label="Confirmar custos e créditos" checked={input.costConfirmed} onChange={v=>edit("costConfirmed",v)}>Confirmei que o custo bruto contém os créditos informados, que não foram deduzidos anteriormente e que o tratamento e a recuperabilidade foram validados (ou explicitamente assumidos para esta projeção). Não representa saldo disponível, compensação ou dinheiro em caixa.</Confirm>
   <h3 style={{marginTop:22}}>Base comercial e tributos da venda</h3>
   <div className="fields" style={grid}>
    <label><span>Formação da base comercial</span><select aria-label="Formação da base comercial" value={input.pricingMode} onChange={e=>edit("pricingMode",e.target.value as SalePreviewInput["pricingMode"])}><option value="manual">Base validada manualmente</option><option value="target_margin">Margem alvo sobre a base</option></select></label>
    {input.pricingMode==="manual"?<Field label="Base de CBS/IBS validada (R$)" value={input.manualBase} onChange={v=>edit("manualBase",v)}/>:<Field label="Margem comercial alvo (%)" value={input.targetMargin} onChange={v=>edit("targetMargin",v)}/>}
   </div>
   {prepared.status==="commercial_base"&&<div style={{...panel,marginTop:12}}><small>Base comercial candidata (sem ICMS/IPI/CBS/IBS)</small><h3 data-sale-base>{money(prepared.baseBrl)}</h3><p style={{fontSize:13,marginBottom:0}}>Custo econômico estimado: {money(prepared.netCostBrl)}. Valide a base do art. 12 e confira o ICMS e IPI para este preço antes de calcular.</p></div>}
   <div className="fields" style={{...grid,marginTop:14}}>
    <Field label="ICMS da venda validado (R$)" value={input.icmsOutput} onChange={v=>edit("icmsOutput",v)}/>
    <Field label="IPI da venda validado (R$)" value={input.ipiOutput} onChange={v=>edit("ipiOutput",v)}/>
   </div>
   <p style={{fontSize:13}}>ICMS e IPI são montantes da saída apurados externamente, com o tratamento estadual e federal aplicável ao preço final. Não são percentuais. A base de CBS/IBS deve incluir todos os valores tributáveis do art. 12 (ex.: frete e seguro cobrados), mas excluir ICMS, IPI, CBS e IBS. Zero somente se confirmado.</p>
   <Confirm label="Confirmar base e tributos de saída" checked={input.outputConfirmed} onChange={v=>edit("outputConfirmed",v)}>Confirmei que a base candidata corresponde à base legal de CBS/IBS para esta venda, inclusive cobranças tributáveis, e que os montantes de ICMS/IPI foram validados para o preço final e não estão incluídos na base. Não inferir benefício estadual ou alíquota de IPI.</Confirm>
   <button className="primary" type="submit" style={{marginTop:16}}>Calcular prévia da venda</button>
  </form>
  {result&&result.status!=="preview"&&<div role="alert" style={{...panel,marginTop:16}}><strong>Prévia não calculada</strong><ul style={{paddingLeft:20}}>{result.issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
  {result?.status==="preview"&&<div aria-live="polite" style={{...panel,marginTop:18}}>
   <small>Estimativa comercial não oficial</small><h2 data-sale-commercial-total>{money(result.commercialTotalBrl)}</h2>
   {([["Custo bruto informado",result.grossCostBrl],["Créditos considerados no custo",result.creditsBrl],["Custo econômico estimado",result.netCostBrl],["Base CBS/IBS",result.baseBrl],["ICMS da venda informado",result.icmsOutputBrl],["IPI da venda informado",result.ipiOutputBrl],["CBS (10,4%)",result.cbsBrl],["IBS estadual (0,05%)",result.ibsStateBrl],["IBS municipal (0,05%)",result.ibsMunicipalBrl],["Diferença comercial sobre custo econômico",result.commercialDifferenceBrl]] as const).map(([label,value])=><div key={label} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"7px 0",borderBottom:"1px solid #dbe5ff"}}><span>{label}</span><strong style={{textAlign:"right"}}>{money(value)}</strong></div>)}
   <div style={{display:"flex",justifyContent:"space-between",gap:12,padding:"10px 0"}}><span>Margem comercial teórica sobre a base</span><strong>{result.commercialMarginPercent.toLocaleString("pt-BR",{maximumFractionDigits:2})}%</strong></div>
   <p style={{fontSize:13}}>Total = base + ICMS + IPI + CBS + IBS. Não é valor de NF-e, lucro líquido, tributos a recolher, crédito do cliente ou compensação; não inclui IRPJ/CSLL ou despesas não informadas. Sem integração com PDF, cálculo oficial ou histórico.</p>
  </div>}
  <details style={{marginTop:18}}><summary>Fundamentos e limites</summary><ul style={{paddingLeft:20,fontSize:13}}><li><a href={SALE_2027_SOURCES.law} rel="noreferrer" target="_blank">LC 214/2025</a> — arts. 10, 12, 47, 344, 347 e 408.</li><li><a href={SALE_2027_SOURCES.senate} rel="noreferrer" target="_blank">Resolução do Senado 61/2026</a> — referência de CBS de 2027, com redução de 0,1 p.p. prevista no art. 347.</li><li><a href={SALE_2027_SOURCES.pgfn} rel="noreferrer" target="_blank">Parecer SEI PGFN 3207/2026/MF</a> — não inclusão de CBS/IBS na base do IPI; ICMS exige avaliação estadual.</li></ul><p style={{fontSize:13}}>Revisão em 21/12/2026. Prévia de preço de venda, não de formação oficial da base de ICMS/IPI, apuração ou escrituração.</p></details>
 </section>
}
