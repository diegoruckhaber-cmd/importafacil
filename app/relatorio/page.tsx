"use client";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { savedSimulationComparable, simulationStatusLabel, simulationProvenanceLabel, type SavedSimulationRecord } from "../../lib/simulation-record";
import { downloadSimulationReportPdf } from "../../lib/simulation-report-pdf";
const br=(n:number)=>Number(n||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const brOrPending=(n:unknown)=>n==null?"A validar":br(Number(n));
export default function Relatorio(){
 const[sim,setSim]=useState<SavedSimulationRecord|null>(null);const[plan,setPlan]=useState("FREE");const[loading,setLoading]=useState(true);const[error,setError]=useState("");const[pdfBusy,setPdfBusy]=useState(false);const[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  const deadline=new Promise<never>((_,reject)=>controller.signal.addEventListener("abort",()=>reject(new Error("Tempo limite excedido.")),{once:true}));
  setLoading(true);setError("");setSim(null);setPlan("FREE");
  async function load(){
   const{data:{user},error:authError}=await supabase.auth.getUser();
   if(!active||controller.signal.aborted)return;
   if(!user&&(!authError||authError.name==="AuthSessionMissingError"||authError.status===401||authError.status===403)){location.href="/auth?mode=login";return}
   if(authError||!user)throw new Error("Não foi possível validar sua sessão.");
   const{data:p,error:profileError}=await supabase.from("profiles").select("plan").eq("id",user.id).abortSignal(controller.signal).maybeSingle();
   if(!active||controller.signal.aborted)return;
   if(profileError)throw new Error("Não foi possível consultar seu plano.");
   const resolvedPlan=String(p?.plan||"FREE").toUpperCase();
   setPlan(resolvedPlan);
   if(resolvedPlan!=="PRO"){setLoading(false);return}
   const id=new URLSearchParams(location.search).get("id");
   let q=supabase.from("simulations").select("id,name,input,result,created_at,server_execution").eq("user_id",user.id);
   if(id)q=q.eq("id",id);
   const{data,error:listError}=id?await q.abortSignal(controller.signal).maybeSingle():await q.eq("result->>contract","importafacil-simulation-v2").not("result->summary","is",null).order("created_at",{ascending:false}).limit(1).abortSignal(controller.signal);
   if(!active||controller.signal.aborted)return;
   if(listError)throw new Error("Não foi possível consultar o relatório.");
   const candidates=(Array.isArray(data)?data:data?[data]:[]) as SavedSimulationRecord[];
   const chosen=candidates.find(savedSimulationComparable)||null;
   if(!chosen)setError("Nenhuma simulação calculada foi encontrada para gerar o relatório.");
   setSim(chosen);setLoading(false);
  }
  Promise.race([load(),deadline]).catch(()=>{if(active){setError("Relatório temporariamente indisponível. Tente novamente.");setLoading(false)}}).finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);controller.abort()};
 },[retry]);
 if(loading)return <main className="productLoading" role="status">Carregando relatório...</main>;if(error)return <main className="productContentPage"><div className="productLocked" role="alert"><h1>Relatório indisponível</h1><p>{error}</p><div className="productPageActions"><button className="primaryBtn" onClick={()=>setRetry(x=>x+1)}>Tentar novamente</button><a href="/dashboard" className="secondaryBtn">Meu painel</a></div></div></main>;if(plan!=="PRO")return <main className="productContentPage"><div className="productLocked"><small className="productEyebrow">RECURSO PRO</small><h1 className="productPageTitle">Relatório executivo da importação.</h1><p className="accountIntro">Consolide desembolso, custo econômico líquido, tributos, créditos, defesa comercial, margem e pontos de atenção em um documento pronto para decisão.</p><a href="/upgrade" className="primaryBtn">Conhecer o PRO</a></div></main>;if(error||!sim)return <main className="productContentPage"><div className="productLocked"><h1>Relatório indisponível</h1><p>{error}</p><a href="/dashboard" className="accountBack">← Meu painel</a></div></main>;
 const r=sim.result,s=r.summary;const reportFinal=r.status==="calculated"||r.status==="alert";
 return <main className="productContentPage"><div className="productContentShell"><div className="productPageTop"><a href="/dashboard" className="accountBack">← Meu painel</a><div className="productPageActions"><button onClick={async()=>{if(!reportFinal)return;setPdfBusy(true);try{await downloadSimulationReportPdf(sim)}finally{setPdfBusy(false)}}} disabled={pdfBusy||!reportFinal} title={reportFinal?"Gerar relatório executivo em PDF":"Resolva as pendências antes de gerar o PDF executivo"} className="primaryBtn">{pdfBusy?"Gerando PDF...":reportFinal?"Baixar PDF personalizado":"PDF disponível após concluir"}</button><button onClick={()=>window.print()} className="secondaryBtn">Imprimir página</button></div></div><article className="productArticle"><small className="productEyebrow">IMPORTAFÁCIL · RELATÓRIO EXECUTIVO</small><h1 className="productPageTitle">{sim.name||"Simulação de importação"}</h1><p className="productMeta">Simulação criada em {new Date(sim.created_at).toLocaleString("pt-BR")}</p><div style={{margin:"22px 0",padding:15,borderRadius:12,background:r.status==="calculated"?"#eef8f0":"#fff7df"}}><b>Status: {simulationStatusLabel(r.status)}</b></div><p>{simulationProvenanceLabel(sim)}</p><h2>Resumo financeiro</h2><div style={grid}>{[["Mercadorias",s.merchandiseBrl],["Valor aduaneiro",s.customsValueBrl],["Tributos de importação",s.importTaxesBrl],["Defesa comercial",s.defenseCommercialBrl],["Economia ICMS-importação",s.icmsImportSavingsBrl],["Desembolso bruto estimado",s.grossDisbursementBrl??s.landedCostBrl],["Custo econômico líquido",s.economicNetCostBrl],["Receita na margem alvo",s.targetRevenueBrl],["Lucro estimado",s.estimatedProfitBrl]].map(([a,b])=><Metric key={String(a)} label={String(a)} value={brOrPending(b)}/>)}</div><h2 style={{marginTop:30}}>Itens</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr><th style={th}>Item</th><th style={th}>NCM</th><th style={th}>Origem</th><th style={th}>Custo/un.</th><th style={th}>Margem</th><th style={th}>Preço alvo/un.</th></tr></thead><tbody>{(r.items||[]).map((x:any)=><tr key={x.itemId}><td style={td}>{x.name}</td><td style={td}>{x.ncm}</td><td style={td}>{x.origin}</td><td style={td}>{br(x.commercial?.breakEvenPricePerUnitBrl)}</td><td style={td}>{Number(x.commercial?.targetMarginPercent||0).toLocaleString("pt-BR")}%</td><td style={td}>{br(x.commercial?.targetSalePricePerUnitBrl)}</td></tr>)}</tbody></table></div>{r.attentionPoints?.length>0&&<><h2 style={{marginTop:30}}>Pontos de atenção</h2><div style={{padding:18,borderRadius:12,background:"#fff7df"}}><ul>{r.attentionPoints.map((x:string,i:number)=><li key={i} style={{marginBottom:6}}>{x}</li>)}</ul></div></>}<h2 style={{marginTop:30}}>Conclusão</h2><p style={{lineHeight:1.7,color:"#444"}}>Este relatório reproduz o resultado oficial salvo da simulação. Nenhuma alíquota ou benefício é recalculado nesta tela. Preço de equilíbrio, margem e lucro partem do custo econômico líquido quando os créditos puderem ser estimados e não incorporam automaticamente os tributos incidentes na venda.</p></article></div></main>;
}
function Metric({label,value}:{label:string;value:string}){return <div style={metric}><small style={{color:"#777"}}>{label}</small><div style={{fontSize:21,fontWeight:800,marginTop:5}}>{value}</div></div>}
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12} as const;const metric={padding:18,border:"1px solid #eee",borderRadius:12} as const;const th:React.CSSProperties={textAlign:"left",padding:10,borderBottom:"1px solid #ddd",fontSize:13,color:"#666"};const td:React.CSSProperties={padding:10,borderBottom:"1px solid #eee"};

