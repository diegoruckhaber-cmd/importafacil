"use client";
import {useState,type ReactNode} from "react";
import {calculateSale2027Preview,prepareSale2027CommercialBase,emptySaleCredits,emptySaleRateOutput,emptySaleComparison2026,calculateSale2026Comparison,SALE_UFS,SALE_CREDIT_FIELDS,SALE_2027_SOURCES,type SalePreviewInput,type SaleRateOutputInput,type SaleComparison2026Input} from "../../lib/reform-2027-sale-preview";
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12};
const panel={background:"#f8faff",border:"1px solid #dbe5ff",borderRadius:12,padding:16,color:"#344054"};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function Field({label,value,onChange,date=false}:{label:string;value:string;onChange:(v:string)=>void;date?:boolean}){return <label><span>{label}</span><input aria-label={label} type={date?"date":"text"} inputMode={date?undefined:"decimal"} value={value} placeholder={date?undefined:"0,00"} onChange={e=>onChange(e.target.value)}/></label>}
function Confirm({label,checked,onChange,children}:{label:string;checked:boolean;onChange:(b:boolean)=>void;children:ReactNode}){return <label style={{...panel,display:"flex",gap:10,alignItems:"flex-start",marginTop:14,fontSize:14,lineHeight:1.5}}><input aria-label={label} type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:3}} checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{children}</span></label>}
export default function Reform2027SalePreview(){
 const [input,setInput]=useState<SalePreviewInput>({releaseDate:"",supplyDate:"",ncm:"",modality:"",scopeConfirmed:false,grossCost:"",credits:emptySaleCredits(),costConfirmed:false,pricingMode:"manual",manualBase:"",targetMargin:"",icmsOutput:"",ipiOutput:"",outputConfirmed:false,outputMode:"amounts",rateOutput:emptySaleRateOutput()});
 const [submitted,setSubmitted]=useState(false);
 const [compareEnabled,setCompareEnabled]=useState(false);
 const [comparison,setComparison]=useState<SaleComparison2026Input>(emptySaleComparison2026);
 const editComparison=<K extends keyof SaleComparison2026Input,>(key:K,value:SaleComparison2026Input[K])=>{
  setComparison(old=>({...old,[key]:value,...(key!=="confirmed"?{confirmed:false}:{})}));setSubmitted(false);
 };
 const rateOutput=input.rateOutput??emptySaleRateOutput();
 const editRate=<K extends keyof SaleRateOutputInput,>(key:K,value:SaleRateOutputInput[K])=>edit("rateOutput",{...rateOutput,[key]:value,...(key!=="ordinaryB2BConfirmed"?{ordinaryB2BConfirmed:false}:{})});
 const edit=<K extends keyof SalePreviewInput,>(key:K,value:SalePreviewInput[K])=>{
  setInput(old=>({...old,[key]:value,...(["releaseDate","supplyDate","ncm","modality"].includes(key)?{scopeConfirmed:false,costConfirmed:false,rateOutput:{...(old.rateOutput??emptySaleRateOutput()),ordinaryB2BConfirmed:false}}:{}),...(["grossCost","credits"].includes(key)?{costConfirmed:false}:{}),...(key!=="outputConfirmed"?{outputConfirmed:false}:{})}));setSubmitted(false);
  if(key!=="outputConfirmed")setComparison(old=>({...old,confirmed:false}));
 };
 const prepared=prepareSale2027CommercialBase(input);
 const result=submitted?calculateSale2027Preview(input):null;
 const comparisonResult=compareEnabled&&result?.status==="preview"?calculateSale2026Comparison(comparison,result):null;
 return <section className="card" aria-labelledby="sale-2027-heading" style={{marginBottom:18}}>
  <h2 id="sale-2027-heading">Formação de preço de venda · 2027</h2>
  <p>Prévia comercial de um lote de mercadoria importada. Não calcula o custo de importação nem determina a alíquota de saída ou a nota fiscal oficial; permite projetar os tributos com premissas validadas.</p>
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
   {prepared.status==="commercial_base"&&<div style={{...panel,marginTop:12}}><small>Base comercial candidata (sem ICMS/IPI/CBS/IBS)</small><h3 data-sale-base>{money(prepared.baseBrl)}</h3><p style={{fontSize:13,marginBottom:0}}>Custo econômico estimado: {money(prepared.netCostBrl)}. Valide a base do art. 12 e as premissas de ICMS/IPI deste preço antes de calcular.</p></div>}
   <div className="fields" style={{...grid,marginTop:14}}>
    <label><span>Apuração de ICMS e IPI na venda</span><select aria-label="Apuração de ICMS e IPI na venda" value={input.outputMode??"amounts"} onChange={e=>edit("outputMode",e.target.value as SalePreviewInput["outputMode"])}><option value="amounts">Montantes validados manualmente</option><option value="rates">Calcular por alíquotas confirmadas</option></select></label>
   </div>
   {input.outputMode==="rates"?<>
    <p style={{fontSize:13}}>Somente venda ordinária entre contribuintes para revenda/industrialização, sem benefícios ou regimes especiais na saída. Nenhuma alíquota ou interpretação estadual será presumida. Se o caso não se enquadra, use montantes validados manualmente.</p>
    <div className="fields" style={grid}>
     <label><span>UF do estabelecimento vendedor</span><select aria-label="UF do estabelecimento vendedor" value={rateOutput.sourceUf} onChange={e=>editRate("sourceUf",e.target.value)}><option value="">Selecione</option>{SALE_UFS.map(uf=><option key={uf} value={uf}>{uf}</option>)}</select></label>
     <label><span>UF do comprador</span><select aria-label="UF do comprador" value={rateOutput.destinationUf} onChange={e=>editRate("destinationUf",e.target.value)}><option value="">Selecione</option>{SALE_UFS.map(uf=><option key={uf} value={uf}>{uf}</option>)}</select></label>
     <Field label="Alíquota de ICMS da venda 2027 (%)" value={rateOutput.icmsRate} onChange={v=>editRate("icmsRate",v)}/>
     <Field label="Alíquota de IPI da venda 2027 (%)" value={rateOutput.ipiRate} onChange={v=>editRate("ipiRate",v)}/>
     <label><span>CBS/IBS na base do ICMS</span><select aria-label="CBS/IBS na base do ICMS" value={rateOutput.icmsConsumptionTreatment} onChange={e=>editRate("icmsConsumptionTreatment",e.target.value as SaleRateOutputInput["icmsConsumptionTreatment"])}><option value="">A validar — selecione</option><option value="include">Incluir CBS e IBS</option><option value="exclude">Excluir CBS e IBS</option></select></label>
     <label><span>Referência fiscal das premissas</span><input aria-label="Referência fiscal das premissas" maxLength={300} value={rateOutput.legalReference} onChange={e=>editRate("legalReference",e.target.value)} placeholder="Ato, consulta ou orientação validada"/></label>
    </div>
    <p style={{fontSize:13}}>A posição da Sefaz-SP na RC 32505/2025 é de inclusão quando exigíveis; não se estende automaticamente às demais UFs. ICMS calculado por dentro; IPI calculado sobre o preço da mercadoria com ICMS, sem os próprios IPI, CBS e IBS. A alíquota aplicável do IPI em 2027 exige confirmação específica — inclusive eventual zero.</p>
    <Confirm label="Confirmar operação B2B e alíquotas" checked={rateOutput.ordinaryB2BConfirmed} onChange={v=>editRate("ordinaryB2BConfirmed",v)}>Confirmei a venda entre contribuintes para revenda/industrialização, a exclusão do IPI da base do ICMS e a composição das bases, alíquotas e tratamento de CBS/IBS no ICMS, sem presunção de incentivo, crédito outorgado ou benefício específico na saída.</Confirm>
   </>:<>
    <div className="fields" style={{...grid,marginTop:14}}>
     <Field label="ICMS da venda validado (R$)" value={input.icmsOutput} onChange={v=>edit("icmsOutput",v)}/>
     <Field label="IPI da venda validado (R$)" value={input.ipiOutput} onChange={v=>edit("ipiOutput",v)}/>
    </div>
    <p style={{fontSize:13}}>ICMS e IPI são montantes da saída apurados externamente, com o tratamento estadual e federal aplicável ao preço final. Não são percentuais. Zero somente se confirmado.</p>
   </>}
   <p style={{fontSize:13}}>A base de CBS/IBS deve incluir os valores tributáveis do art. 12 (ex.: frete e seguro cobrados), mas excluir ICMS, IPI, CBS e IBS.</p>
   <Confirm label="Confirmar base e tributos de saída" checked={input.outputConfirmed} onChange={v=>edit("outputConfirmed",v)}>Confirmei a composição da base legal de CBS/IBS e as premissas de ICMS/IPI para esta venda. Nenhum tributo deve ser contado duas vezes.</Confirm>
   <h3 style={{marginTop:22}}>Comparativo comercial com 2026 (opcional)</h3>
   <Confirm label="Comparar cenário de 2026" checked={compareEnabled} onChange={v=>{setCompareEnabled(v);setComparison(old=>({...old,confirmed:false}));setSubmitted(false)}}>Comparar com 2026 mantendo o mesmo custo econômico e a mesma base comercial líquida de impostos da venda. Não recalcula a nacionalização nem os créditos de 2026.</Confirm>
   {compareEnabled&&<>
    <div className="fields" style={{...grid,marginTop:14}}>
     <Field label="Data de referência de 2026" date value={comparison.referenceDate} onChange={v=>editComparison("referenceDate",v)}/>
     <Field label="ICMS de saída 2026 (%)" value={comparison.icmsRate} onChange={v=>editComparison("icmsRate",v)}/>
     <Field label="IPI de saída 2026 (%)" value={comparison.ipiRate} onChange={v=>editComparison("ipiRate",v)}/>
     <Field label="PIS de saída 2026 (%)" value={comparison.pisRate} onChange={v=>editComparison("pisRate",v)}/>
     <Field label="Cofins de saída 2026 (%)" value={comparison.cofinsRate} onChange={v=>editComparison("cofinsRate",v)}/>
    </div>
    <Confirm label="Confirmar premissas de 2026" checked={comparison.confirmed} onChange={v=>editComparison("confirmed",v)}>Cenário hipotético B2B ordinário comparável aos dois anos, alíquotas de 2026 validadas, IPI fora da base de ICMS, exclusão do ICMS destacado e do IPI da base de PIS/Cofins, e dispensa do recolhimento de IBS/CBS conforme art. 348 da LC 214/2025. Não representa uma operação histórica efetiva.</Confirm>
   </>}
   <button className="primary" type="submit" style={{marginTop:16}}>Calcular prévia da venda</button>
  </form>
  {result&&result.status!=="preview"&&<div role="alert" style={{...panel,marginTop:16}}><strong>Prévia não calculada</strong><ul style={{paddingLeft:20}}>{result.issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
  {result?.status==="preview"&&<div aria-live="polite" style={{...panel,marginTop:18}}>
   <small>Estimativa comercial não oficial</small><h2 data-sale-commercial-total>{money(result.commercialTotalBrl)}</h2>
   {([["Custo bruto informado",result.grossCostBrl],["Créditos considerados no custo",result.creditsBrl],["Custo econômico estimado",result.netCostBrl],["Preço líquido de tributos da venda (base CBS/IBS)",result.baseBrl],[result.outputMode==="rates"?`ICMS da venda (${result.icmsRatePercent}%)`:"ICMS da venda informado",result.icmsOutputBrl],[result.outputMode==="rates"?`IPI da venda (${result.ipiRatePercent}%)`:"IPI da venda informado",result.ipiOutputBrl],["CBS (10,4%)",result.cbsBrl],["IBS estadual (0,05%)",result.ibsStateBrl],["IBS municipal (0,05%)",result.ibsMunicipalBrl],["Preço da mercadoria com ICMS, antes de IPI/CBS/IBS",result.merchandisePriceBrl],["Total de tributos da venda",result.saleTaxesBrl],["Diferença comercial sobre custo econômico",result.commercialDifferenceBrl]] as const).map(([label,value])=><div key={label} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"7px 0",borderBottom:"1px solid #dbe5ff"}}><span>{label}</span><strong style={{textAlign:"right"}}>{money(value)}</strong></div>)}
   <div style={{display:"flex",justifyContent:"space-between",gap:12,padding:"10px 0"}}><span>Margem comercial teórica sobre a base</span><strong>{result.commercialMarginPercent.toLocaleString("pt-BR",{maximumFractionDigits:2})}%</strong></div>
   {result.outputMode==="rates"&&<div style={{marginTop:12,padding:10,border:"1px solid #dbe5ff",borderRadius:8,fontSize:13,overflowWrap:"anywhere"}}><strong>Memória do cálculo de saída</strong><p>Base ICMS: {money(result.icmsBaseBrl!)} · {result.icmsConsumptionTreatment==="include"?"inclui CBS/IBS":"exclui CBS/IBS"}. Base IPI: {money(result.ipiBaseBrl!)}. ICMS por dentro, IPI por fora. UF vendedor / comprador: {rateOutput.sourceUf} / {rateOutput.destinationUf}.</p><p style={{marginBottom:0}}>Referência informada: {result.legalReference}</p></div>}
   <p style={{fontSize:13}}>Total = base + ICMS + IPI + CBS + IBS. Não é valor de NF-e, lucro líquido, tributos a recolher, crédito do cliente ou compensação; não inclui IRPJ/CSLL ou despesas não informadas. Sem integração com PDF, cálculo oficial ou histórico.</p>
  </div>}
  {comparisonResult&&comparisonResult.status!=="comparison"&&<div role="alert" style={{...panel,marginTop:16}}><strong>Comparativo 2026 não calculado</strong><ul style={{paddingLeft:20}}>{comparisonResult.issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
  {comparisonResult?.status==="comparison"&&result?.status==="preview"&&<div style={{...panel,marginTop:18}} aria-live="polite">
   <h3>2026 × 2027 · Base econômica constante</h3>
   <p style={{fontSize:13}}>Valores totais em reais, antes de créditos de saída, sem diferença de custo de importação. As alíquotas de cada ano são premissas independentes.</p>
   <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)",gap:5,fontSize:12,alignItems:"center"}}>
    <strong>Indicador</strong><strong style={{textAlign:"right"}}>2026</strong><strong style={{textAlign:"right"}}>2027</strong>
    {([["Base líquida comercial",comparisonResult.baseBrl,result.baseBrl],["ICMS",comparisonResult.icmsBrl,result.icmsOutputBrl],["IPI",comparisonResult.ipiBrl,result.ipiOutputBrl],["PIS",comparisonResult.pisBrl,null],["Cofins",comparisonResult.cofinsBrl,null],["CBS",null,result.cbsBrl],["IBS",null,result.ibsBrl],["Total de tributos",comparisonResult.saleTaxesBrl,result.saleTaxesBrl],["Preço total estimado",comparisonResult.commercialTotalBrl,result.commercialTotalBrl]] as const).map(([label,v26,v27])=><div key={label} style={{display:"contents"}}><span style={{borderTop:"1px solid #dbe5ff",padding:"7px 0",overflowWrap:"anywhere"}}>{label}</span><strong style={{borderTop:"1px solid #dbe5ff",padding:"7px 0",textAlign:"right",overflowWrap:"anywhere"}}>{v26===null?"—":money(v26)}</strong><strong style={{borderTop:"1px solid #dbe5ff",padding:"7px 0",textAlign:"right",overflowWrap:"anywhere"}}>{v27===null?"—":money(v27)}</strong></div>)}
   </div>
   <p style={{fontSize:13}}>Bases 2026: PIS/Cofins {money(comparisonResult.pisCofinsBaseBrl)}; ICMS e IPI {money(comparisonResult.icmsBaseBrl)}. IBS/CBS teste sem acréscimo, sob condição confirmada de dispensa.</p>
   <strong>Variação estimada do preço (2027 − 2026)</strong><h3 data-sale-compare-delta>{money(comparisonResult.deltaTotalBrl)} ({comparisonResult.deltaPercent.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}%)</h3>
  </div>}
  <details style={{marginTop:18}}><summary>Fundamentos e limites</summary><ul style={{paddingLeft:20,fontSize:13}}><li><a href={SALE_2027_SOURCES.law} rel="noreferrer" target="_blank">LC 214/2025</a> — arts. 10, 12, 47, 344, 347 e 408.</li><li><a href={SALE_2027_SOURCES.senate} rel="noreferrer" target="_blank">Resolução do Senado 61/2026</a> — referência de CBS de 2027, com redução de 0,1 p.p. prevista no art. 347.</li><li><a href={SALE_2027_SOURCES.icms} rel="noreferrer" target="_blank">LC 87/1996, art. 13</a> — ICMS por dentro e hipótese B2B de exclusão do IPI.</li><li><a href={SALE_2027_SOURCES.spConsult} rel="noreferrer" target="_blank">Sefaz-SP, RC 32505/2025</a> — posição estadual, não regra nacional.</li><li><a href={SALE_2027_SOURCES.ipi} rel="noreferrer" target="_blank">RIPI, art. 190</a> — valor da operação de saída.</li><li><a href={SALE_2027_SOURCES.pisCofins} rel="noreferrer" target="_blank">PGFN, Tema 69</a> — exclusão do ICMS destacado de PIS/Cofins.</li><li><a href={SALE_2027_SOURCES.grossRevenue} rel="noreferrer" target="_blank">DL 1.598/1977, art. 12 §4º</a> — tributos destacados na condição de mero depositário.</li><li><a href={SALE_2027_SOURCES.testYear} rel="noreferrer" target="_blank">Receita Federal</a> — dispensa condicionada do recolhimento em 2026.</li><li><a href={SALE_2027_SOURCES.pgfn} rel="noreferrer" target="_blank">Parecer SEI PGFN 3207/2026/MF</a> — não inclusão de CBS/IBS na base do IPI; ICMS exige avaliação estadual.</li></ul><p style={{fontSize:13}}>Revisão em 22/12/2026. A aritmética não homologa o tratamento fiscal, os créditos, as alíquotas ou a escrituração.</p></details>
 </section>
}
