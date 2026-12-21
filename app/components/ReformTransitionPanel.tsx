"use client";
import {useState} from "react";
import {assessTransitionDates,assessLegacyCredits,assessImportStock,TRANSITION_SOURCES,type TransitionDatesInput,type LegacyCreditsInput,type ImportStockInput} from "../../lib/reform-2026-2027-transition";

const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12};
const panel={background:"#f8faff",border:"1px solid #dbe5ff",borderRadius:12,padding:16,color:"#344054",lineHeight:1.5};
const brl=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
function Message({issues}:{issues:string[]}) {return <div role="alert" style={{...panel,marginTop:14}}><strong>Prévia não concluída</strong><ul style={{paddingLeft:20}}>{issues.map(i=><li key={i}>{i}</li>)}</ul></div>}
function Confirm({label,checked,onChange,children}:{label:string;checked:boolean;onChange:(b:boolean)=>void;children:React.ReactNode}) {return <label style={{...panel,display:"flex",alignItems:"flex-start",gap:10,marginTop:14,fontSize:14}}><input aria-label={label} type="checkbox" style={{width:18,height:18,flexShrink:0,marginTop:3}} checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{children}</span></label>}
function Field({label,value,onChange,date=false}:{label:string;value:string;onChange:(v:string)=>void;date?:boolean}) {return <label><span>{label}</span><input aria-label={label} type={date?"date":"text"} inputMode={date?undefined:"decimal"} placeholder={date?undefined:"0,00"} value={value} onChange={e=>onChange(e.target.value)}/></label>}

const importLabels={
  legacy_2026:["Importação em 2026","PIS/Cofins-Importação conforme o regime do registro. Para a liberação em 2026, confira a dispensa de recolhimento CBS/IBS e obrigações acessórias aplicáveis."],
  cross_year_nonduplication:["Registro 2026 · liberação 2027","Para a mesma operação ordinária confirmada, o art. 408 da LC 214/2025 impede exigir CBS quando o fato gerador de PIS/Cofins ocorreu até 31/12/2026. PIS/Cofins permanece conforme a legislação anterior. IBS exige avaliação separada pela liberação; o art. 408 não concede dispensa de IBS."],
  new_2027:["Importação em 2027","Avalie CBS e IBS conforme o regime e a liberação de 2027; a prévia de tributação integral está disponível na simulação com data de registro de 2027."],
} as const;
const saleLabels={
  not_assessed:["Venda não analisada","Nenhuma conclusão sobre o faturamento."],
  legacy_supply:["Fornecimento em 2026","A emissão da NF em 2027, isoladamente, não define o fato gerador. Valide o regime anterior e a competência; o art. 408 protege contra duplicidade de CBS na mesma situação, observadas as exceções."],
  new_supply:["Fornecimento em 2027","Venda distinta da importação, sujeita ao tratamento de CBS/IBS vigente no fornecimento, sem transportar automaticamente PIS/Cofins da importação para a venda. Analise a base, enquadramento e créditos desta operação."],
  manual_review:["Venda requer revisão","Antecipação, regime especial, divergência de datas ou outro fato exige revisão individual. Nenhum imposto da venda calculado."],
} as const;

export default function ReformTransitionPanel({registrationDate}:{registrationDate:string}) {
  const [tab,setTab]=useState<"dates"|"legacy"|"stock">("dates");
  const [dates,setDates]=useState<TransitionDatesInput>({registrationDate,releaseDate:"",ordinaryImportConfirmed:false,saleMode:"none",supplyDate:"",invoiceDate:""});
  const [legacy,setLegacy]=useState<LegacyCreditsInput>({pisBalance:"",cofinsBalance:"",confirmed:false});
  const [stock,setStock]=useState<ImportStockInput>({eligibility:"",conditionsConfirmed:false,appropriationDate:"",pisPaid:"",cofinsPaid:"",cofinsAdditionalPaid:""});
  const [submitted,setSubmitted]=useState(false);
  const editDate=<K extends keyof TransitionDatesInput,>(k:K,v:TransitionDatesInput[K])=>{setDates(d=>({...d,[k]:v,...(k==="ordinaryImportConfirmed"?{}:{ordinaryImportConfirmed:false})}));setSubmitted(false)};
  const editLegacy=<K extends keyof LegacyCreditsInput,>(k:K,v:LegacyCreditsInput[K])=>{setLegacy(d=>({...d,[k]:v,...(k==="confirmed"?{}:{confirmed:false})}));setSubmitted(false)};
  const editStock=<K extends keyof ImportStockInput,>(k:K,v:ImportStockInput[K])=>{setStock(d=>({...d,[k]:v,...(k==="conditionsConfirmed"?{}:{conditionsConfirmed:false})}));setSubmitted(false)};
  const dateResult=submitted&&tab==="dates"?assessTransitionDates(dates):null;
  const legacyResult=submitted&&tab==="legacy"?assessLegacyCredits(legacy):null;
  const stockResult=submitted&&tab==="stock"?assessImportStock(stock):null;
  return <section className="card" aria-labelledby="transition-heading" style={{marginBottom:18}}>
    <h2 id="transition-heading">Transição tributária 2026–2027</h2>
    <p>Diagnóstico independente. Não gera cálculo oficial, compensação, PDF ou histórico; não altera os custos da simulação.</p>
    <div role="group" aria-label="Análise da transição" style={{display:"flex",flexWrap:"wrap",gap:8,margin:"16px 0"}}>
      {([["dates","Datas da operação"],["legacy","Créditos anteriores"],["stock","Estoque importado"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} className={tab===key?"primary":"secondaryBtn"} onClick={()=>{setTab(key);setSubmitted(false)}}>{label}</button>)}
    </div>
    <form noValidate onSubmit={e=>{e.preventDefault();setSubmitted(true)}}>
      {tab==="dates"&&<>
        <h3>Importação e faturamento</h3>
        <div className="fields" style={grid}>
          <Field label="Registro da importação" date value={dates.registrationDate} onChange={v=>editDate("registrationDate",v)}/>
          <Field label="Liberação aduaneira" date value={dates.releaseDate} onChange={v=>editDate("releaseDate",v)}/>
          <label><span>Faturamento / fornecimento</span><select aria-label="Faturamento / fornecimento" value={dates.saleMode} onChange={e=>editDate("saleMode",e.target.value as TransitionDatesInput["saleMode"])}><option value="none">Não analisar venda</option><option value="regular_confirmed">Venda distinta ordinária, sem antecipação</option><option value="manual_review">Antecipação, regime especial ou situação incerta</option></select></label>
          {dates.saleMode==="regular_confirmed"&&<><Field label="Data efetiva do fornecimento" date value={dates.supplyDate} onChange={v=>editDate("supplyDate",v)}/><Field label="Data da nota fiscal" date value={dates.invoiceDate} onChange={v=>editDate("invoiceDate",v)}/></>}
        </div>
        <Confirm label="Confirmar operação ordinária" checked={dates.ordinaryImportConfirmed} onChange={v=>editDate("ordinaryImportConfirmed",v)}>Confirmei que as datas correspondem aos fatos geradores da mesma importação definitiva ordinária, sem exceções do art. 408 (inclusive regimes opcionais), suspensão ou regime especial. Se selecionei venda ordinária, esta é distinta da importação, com data de fornecimento confirmada e sem pagamento antecipado.</Confirm>
        <button type="submit" className="primary" style={{marginTop:16}}>Analisar datas da operação</button>
        {dateResult&&(dateResult.status==="diagnostic"?<div style={{...panel,marginTop:16}} aria-live="polite" data-transition-status={dateResult.importStage}><h3>{importLabels[dateResult.importStage][0]}</h3><p>{importLabels[dateResult.importStage][1]}</p><h3>{saleLabels[dateResult.saleStage][0]}</h3><p>{saleLabels[dateResult.saleStage][1]}</p><small>Sem cálculo de tributos, formação de preço ou reconhecimento de créditos.</small></div>:<Message issues={dateResult.issues}/>)}
      </>}
      {tab==="legacy"&&<>
        <h3>Créditos de PIS/Cofins anteriores (art. 378)</h3>
        <p>Informe apenas saldos de créditos legalmente constituídos, ainda não aproveitados, não prescritos e respaldados pela escrituração. Não informe o total de tributos pagos nem valores do crédito presumido de estoque.</p>
        <div className="fields" style={grid}><Field label="Saldo de crédito PIS (R$)" value={legacy.pisBalance} onChange={v=>editLegacy("pisBalance",v)}/><Field label="Saldo de crédito Cofins (R$)" value={legacy.cofinsBalance} onChange={v=>editLegacy("cofinsBalance",v)}/></div>
        <Confirm label="Confirmar saldos anteriores" checked={legacy.confirmed} onChange={v=>editLegacy("confirmed",v)}>Confirmei os saldos remanescentes válidos na escrituração fiscal, não utilizados, sem valores duplicados ou vedados, observados os prazos originais.</Confirm>
        <button className="primary" type="submit" style={{marginTop:16}}>Conferir saldos anteriores</button>
        {legacyResult&&(legacyResult.status==="preview"?<div aria-live="polite" style={{...panel,marginTop:14}}><small>Saldo informado para revisão fiscal</small><h2 data-transition-legacy-total>{brl(legacyResult.balanceBrl)}</h2><p>Potencial utilização conforme art. 378 e legislação original. Não representa crédito novo, dinheiro disponível, compensação executada ou ressarcimento garantido.</p></div>:<Message issues={legacyResult.issues}/>)}
      </>}
      {tab==="stock"&&<>
        <h3>Crédito presumido do estoque importado (art. 381)</h3>
        <p>Prévia limitada a mercadorias novas importadas e próprias para revenda, regime cumulativo em 31/12/2026, sem apuração anterior de crédito por esse regime, e sujeição ao regime regular da CBS. Outros estoques exigem revisão específica.</p>
        <div className="fields" style={grid}>
          <label><span>Hipótese aplicável</span><select aria-label="Hipótese aplicável" value={stock.eligibility} onChange={e=>editStock("eligibility",e.target.value as ImportStockInput["eligibility"])}><option value="">Selecione</option><option value="cumulative_resale">Regime cumulativo · mercadoria importada para revenda</option><option value="other_review">Monofásico, substituição, crédito parcial ou outro</option><option value="not_eligible">Não elegível / não confirmado</option></select></label>
          <Field label="Data de apropriação prevista" date value={stock.appropriationDate} onChange={v=>editStock("appropriationDate",v)}/>
          <Field label="PIS-Importação pago (R$)" value={stock.pisPaid} onChange={v=>editStock("pisPaid",v)}/>
          <Field label="Cofins-Importação paga total (R$)" value={stock.cofinsPaid} onChange={v=>editStock("cofinsPaid",v)}/>
          <Field label="Adicional de Cofins incluído no total (R$)" value={stock.cofinsAdditionalPaid} onChange={v=>editStock("cofinsAdditionalPaid",v)}/>
        </div>
        <p style={{fontSize:13}}>Informe os valores efetivamente pagos e atribuíveis às quantidades próprias em estoque elegível na abertura de 2027, sem incluir mercadorias já vendidas, nem o crédito do art. 378. Não use 9,25% sobre o estoque importado. Informe zero no adicional somente se não pago.</p>
        <Confirm label="Confirmar critérios do estoque" checked={stock.conditionsConfirmed} onChange={v=>editStock("conditionsConfirmed",v)}>Para esta estimativa, confirmo as premissas de inventário de 31/12/2026, mercadoria nova importada própria para revenda, segregação do estoque, regime cumulativo sem crédito anterior e sujeição ao regime regular da CBS. Não há alíquota zero, isenção, suspensão, não incidência ou bens de uso pessoal, ativo ou de terceiros. Valores respaldados por documentação fiscal; a elegibilidade efetiva depende do inventário e da escrituração.</Confirm>
        <button className="primary" type="submit" style={{marginTop:16}}>Estimar crédito de estoque</button>
        {stockResult&&(stockResult.status==="preview"?<div style={{...panel,marginTop:16}} aria-live="polite"><small>Crédito presumido estimado · não oficial</small><h2 data-transition-stock-total>{brl(stockResult.creditBrl)}</h2><p>Uso exclusivo contra CBS em 12 parcelas mensais sucessivas a partir do mês seguinte à apropriação. Sem ressarcimento ou compensação com outros tributos.</p><div style={grid}>{stockResult.installments.map(p=><div key={p.month} style={{display:"flex",justifyContent:"space-between",gap:8}}><span>{p.month.slice(5)}/{p.month.slice(0,4)}</span><strong>{brl(p.estimatedBrl)}</strong></div>)}</div><p style={{fontSize:13}}>Distribuição indicativa com ajuste de centavos; não é apuração fiscal. Revise estornos, devoluções, documentação e prazo de utilização.</p></div>:<Message issues={stockResult.issues}/>)}
      </>}
    </form>
    <details style={{marginTop:18}}><summary>Fundamentos e limites legais</summary><ul style={{paddingLeft:20,fontSize:13}}><li><a href={TRANSITION_SOURCES.lc214} target="_blank" rel="noreferrer">LC 214/2025</a> — arts. 10, 67, 378, 381–383 e 408.</li><li><a href={TRANSITION_SOURCES.law10865} target="_blank" rel="noreferrer">Lei 10.865/2004</a> — arts. 4 e 8, §21.</li><li><a href={TRANSITION_SOURCES.decree} target="_blank" rel="noreferrer">Decreto 12.955/2026</a> — arts. 605–613: inventário em 31/12/2026, registros, guarda documental, estornos e prazos.</li></ul><p style={{fontSize:13}}>Revisão em 21/12/2026. Créditos anteriores e estoque não são somados nem transferidos ao custo. Não contempla regimes excepcionais, preço de venda, cálculo de IBS na virada ou apuração CBS completa.</p></details>
  </section>
}
