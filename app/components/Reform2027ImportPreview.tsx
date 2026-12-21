"use client";
import {useState} from "react";
import {calculateReform2027ImportPreview,emptyReform2027Amounts,REFORM_2027_BASE_FIELDS,REFORM_2027_RATES,REFORM_2027_SOURCES,type Reform2027PreviewResult} from "../../lib/reform-2027-import-preview";

const money=(amount:number)=>amount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,210px),1fr))",gap:12};
const rounded={background:"#f8faff",border:"1px solid #dbe5ff",borderRadius:12,padding:16,color:"#344054"};
export default function Reform2027ImportPreview({registrationDate}:{registrationDate:string}) {
  const [releaseDate,setReleaseDate]=useState("");
  const [ncm,setNcm]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [amounts,setAmounts]=useState(emptyReform2027Amounts);
  const [result,setResult]=useState<Reform2027PreviewResult|null>(null);
  const [submitted,setSubmitted]=useState(false);
  const reset=()=>{setResult(null);setSubmitted(false)};
  const available=registrationDate>=REFORM_2027_RATES.validFrom&&registrationDate<=REFORM_2027_RATES.validTo;
  return <section className="card" aria-labelledby="reform-2027-heading" style={{marginBottom:18}}>
    <div className="resultTop"><div><h2 id="reform-2027-heading">Prévia da reforma tributária 2027</h2>
      <p>Pré-estudo independente de CBS e IBS por item, somente para tributação integral. O cálculo completo da importação ainda não está homologado.</p></div></div>
    {!available ? <div role="alert" style={rounded}>Este exercício não está contemplado pela prévia de 2027. Nenhum cálculo oficial será emitido.</div> : <>
      <div style={grid}>
        {[["CBS","10,4%"],["IBS estadual","0,05%"],["IBS municipal","0,05%"]].map(([label,value])=><div key={label} style={rounded}><small>{label}</small><div style={{fontSize:24,fontWeight:800,color:"#0b1530"}}>{value}</div></div>)}
      </div>
      <form noValidate onSubmit={e=>{e.preventDefault();setSubmitted(true);setResult(calculateReform2027ImportPreview({registrationDate,releaseDate,ncm,classificationConfirmed:confirmed,amounts}));}} style={{marginTop:20}}>
        <div className="fields" style={grid}>
          <label><span>Data de liberação prevista</span><input aria-label="Data de liberação prevista" type="date" value={releaseDate} onChange={e=>{setReleaseDate(e.target.value);setConfirmed(false);reset();}} /></label>
          <label><span>NCM do item</span><input aria-label="NCM do item" inputMode="numeric" maxLength={8} value={ncm} onChange={e=>{setNcm(e.target.value.replace(/\D/g,"").slice(0,8));setConfirmed(false);reset();}} placeholder="8 dígitos" /></label>
        </div>
        <h3 style={{marginTop:22}}>Composição da base (R$)</h3>
        <p style={{fontSize:13}}>Informe valores estimados em reais pela taxa de câmbio aduaneira. Preencha cada componente com o valor aplicável; use zero somente quando confirmado que não incide. Informe os valores já atribuídos ao item, sem duplicar despesas ou tributos.</p>
        <div className="fields" style={grid}>
          {REFORM_2027_BASE_FIELDS.map(({key,label})=><label key={key}><span>{label}</span><input aria-label={label} type="text" inputMode="decimal" value={amounts[key]} placeholder="0,00" onChange={e=>{setAmounts(current=>({...current,[key]:e.target.value}));reset();}}/></label>)}
        </div>
        <p style={{fontSize:13}}>Não inclua IPI, ICMS, ISS, a própria CBS/IBS, PIS/Cofins ou despesas operacionais na base. O valor do IS deve vir de uma avaliação separada; não é calculado aqui.</p>
        <label style={{...rounded,display:"flex",gap:10,alignItems:"flex-start",marginTop:16,fontSize:14,lineHeight:1.5}}>
          <input aria-label="Confirmar tributação integral" type="checkbox" checked={confirmed} style={{width:18,height:18,flexShrink:0,marginTop:3}} onChange={e=>{setConfirmed(e.target.checked);reset();}}/>
          <span>Confirmei no tratamento tributário oficial que este item está sujeito à tributação integral CBS/IBS (cClassTrib 000001), sem redução, suspensão ou regime específico. Os valores acima foram informados separadamente.</span>
        </label>
        <button className="primary" type="submit" style={{marginTop:16}}>Calcular prévia CBS e IBS</button>
      </form>
      {submitted && result && result.status!=="preview" && <div role="alert" style={{marginTop:16,...rounded}}><strong>Prévia não calculada</strong><ul style={{paddingLeft:20}}>{result.issues.map(issue=><li key={issue}>{issue}</li>)}</ul></div>}
      {submitted&&result?.status==="preview"&&<div aria-live="polite" data-reform-preview-status="preview" style={{marginTop:20,...rounded}}>
        <strong>Resultado preliminar · não oficial</strong>
        <div className="costBreakdown" style={{marginTop:12}}>
          {[["Base CBS/IBS",result.baseBrl],["CBS (10,4%)",result.cbsBrl],["IBS estadual (0,05%)",result.ibsStateBrl],["IBS municipal (0,05%)",result.ibsMunicipalBrl],["Total IBS",result.ibsBrl]].map(([label,value])=><div key={String(label)} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"6px 0"}}><span>{label}</span><strong>{money(Number(value))}</strong></div>)}
          <div style={{display:"flex",justifyContent:"space-between",gap:12,borderTop:"1px solid #dbe5ff",paddingTop:12,marginTop:8,color:"#0b1530"}}><b>Total CBS + IBS</b><strong data-reform-total>{money(result.totalCbsIbsBrl)}</strong></div>
        </div>
        <p style={{fontSize:13,marginBottom:0}}>Estimativa aritmética por item, arredondada a centavos. Não representa desembolso total, créditos fiscais, custo líquido ou valor oficial do TTCE. Não gera PDF executivo nem registro no histórico.</p>
      </div>}
      <details style={{marginTop:18}}><summary>Fundamentos legais e limites da prévia</summary>
        <ul style={{fontSize:13,paddingLeft:20}}>
          <li><a href={REFORM_2027_SOURCES.law} target="_blank" rel="noreferrer">LC 214/2025, arts. 67, 69, 70, 71, 344 e 347</a> — fato gerador, composição da base e alíquotas.</li>
          <li><a href={REFORM_2027_SOURCES.senate} target="_blank" rel="noreferrer">Resolução do Senado nº 61/2026</a> — CBS de referência 10,5%, reduzida em 0,1 p.p. em 2027.</li>
          <li><a href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm" target="_blank" rel="noreferrer">Decreto 12.955/2026</a> e <a href="https://cgibs.gov.br/regulamentos" target="_blank" rel="noreferrer">regulamento do IBS (CGIBS)</a>.</li>
          <li><a href={REFORM_2027_SOURCES.classification} target="_blank" rel="noreferrer">Classificação tributária oficial</a> e <a href={REFORM_2027_SOURCES.siscomex} target="_blank" rel="noreferrer">orientação Siscomex nº 100/2026</a>.</li>
        </ul>
        <p style={{fontSize:13}}>Revisão normativa em 21/12/2026. O art. 408 da LC 214/2025 prevê regra de não duplicidade de CBS para fatos geradores de PIS/Cofins anteriores, observadas as exceções legais. Importações com registro ou liberação em exercícios diferentes, reduções por produto, créditos, IPI, ICMS, IS, regimes aduaneiros especiais e faturamento não são homologados por esta prévia.</p>
      </details>
    </>}
  </section>;
}
