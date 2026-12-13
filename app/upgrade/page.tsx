"use client";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import MobileBottomNav from "../components/MobileBottomNav";

export default function Upgrade(){
 const[ready,setReady]=useState(false);
 const[loading,setLoading]=useState(false);
 const[portalLoading,setPortalLoading]=useState(false);
 const[error,setError]=useState("");
 const[plan,setPlan]=useState("FREE");
 const[status,setStatus]=useState("none");
 const[currentPeriodEnd,setCurrentPeriodEnd]=useState<string|null>(null);
 const[notice,setNotice]=useState("");
 const[verified,setVerified]=useState(false);

 useEffect(()=>{(async()=>{
   const{data:{session}}=await supabase.auth.getSession();
   if(!session?.user){location.href="/auth";return}
   const params=new URLSearchParams(window.location.search);
   if(params.get("portal")==="returned")setNotice("As alterações de cobrança são sincronizadas automaticamente após confirmação da Stripe.");
   try{
     const response=await fetch("/api/subscription",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store",signal:AbortSignal.timeout(12000)});
     if(response.ok){
       const data=await response.json();
       setPlan(String(data.plan||"FREE").toUpperCase());
       setStatus(String(data.status||"none"));
       setCurrentPeriodEnd(data.currentPeriodEnd||null);
       setVerified(true);
     } else setError("Não foi possível confirmar sua assinatura. Recarregue a página.");
   }catch{setError("Não foi possível confirmar sua assinatura. Recarregue a página.");}finally{setReady(true)}
 })()},[]);

 async function authenticatedPost(path:string){
   const{data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token){location.href="/auth";return null}
   return fetch(path,{method:"POST",headers:{Authorization:"Bearer "+session.access_token},signal:AbortSignal.timeout(20000)});
 }

 async function checkout(){
   setLoading(true);setError("");
   try {
     const r=await authenticatedPost("/api/checkout");
     if(!r)return;
     const d=await r.json().catch(()=>({}));
     if(!r.ok||typeof d.url!=="string"){setError(d.error||"Não foi possível iniciar o checkout.");return}
     location.href=d.url;
   }catch{setError("Não foi possível iniciar o checkout. Tente novamente.");}finally{setLoading(false)}
 }

 async function manageBilling(){
   setPortalLoading(true);setError("");
   try{
     const r=await authenticatedPost("/api/billing-portal");
     if(!r)return;
     const d=await r.json().catch(()=>({}));
     if(!r.ok||typeof d.url!=="string"){setError(d.error||"Não foi possível abrir o portal de cobrança.");return}
     location.href=d.url;
   }catch{setError("Não foi possível abrir o portal de cobrança. Tente novamente.");}finally{setPortalLoading(false)}
 }

 const isPro=plan==="PRO";
 const periodLabel=currentPeriodEnd?new Date(currentPeriodEnd).toLocaleDateString("pt-BR"):null;
 const statusLabel:Record<string,string>={
   active:"Assinatura ativa",
   trialing:"Período de teste ativo",
   past_due:"Pagamento pendente",
   unpaid:"Pagamento não confirmado",
   canceled:"Assinatura cancelada",
   incomplete:"Ativação pendente",
   incomplete_expired:"Ativação expirada",
   paused:"Assinatura pausada",
   none:"Sem assinatura ativa",
 };
 const friendlyStatus=statusLabel[status]||"Status em atualização";

 return <main className="accountPage"><div className="accountShell">
   <div className="accountCard">
     <a href="/dashboard" className="accountBack">← Voltar ao painel</a>
     <small className="accountEyebrow">IMPORTAFÁCIL PRO</small>
     <h1 className="accountTitle">{isPro?"Seu PRO está ativo.":"Mais decisões. Menos planilhas."}</h1>
     <p className="accountIntro">
       {isPro?"Gerencie sua assinatura, cobrança e documentos sem sair do fluxo do ImportaFácil.":"Tenha as ferramentas que transformam uma simulação em uma decisão de importação."}
     </p>
     {notice&&<div className="productNoticeInfo" role="status" aria-live="polite">{notice}</div>}
     <div className="upgradeBenefits">
       {["Comparação de cenários","Histórico completo de simulações","Relatórios profissionais","Recursos avançados do ImportaFácil"].map(x=><div key={x} className="upgradeBenefit">✓ {x}</div>)}
     </div>
     {isPro?<>
       <div className="billingStatus" role="status">
         <div><b>Plano PRO</b><span>{friendlyStatus}</span></div>
         {periodLabel&&<small>Período atual até {periodLabel}</small>}
       </div>
       <div style={{display:"grid",gap:10}}>
         <button onClick={manageBilling} disabled={portalLoading||!ready||!verified} className="productPrimaryWide">
           {portalLoading?"Abrindo portal...":"Gerenciar assinatura e cobrança"}
         </button>
         <a href="/dashboard" className="productSecondaryWide">Ir para meu painel</a>
       </div>
       <p className="billingFine">No portal seguro da Stripe você pode atualizar a forma de pagamento, consultar faturas e solicitar o cancelamento da assinatura.</p>
     </>:<>
       <div className="priceLine"><strong>R$ 29,90</strong><span>/ mês</span></div>
       <button onClick={checkout} disabled={loading||!ready||!verified} className="productPrimaryWide">{loading?"Abrindo checkout...":"Assinar PRO"}</button>
       <p className="billingFine">O pagamento é processado com segurança pela Stripe. O plano PRO só é liberado após confirmação da assinatura.</p>
     </>}
     {error&&<p className="productError" role="alert">{error}</p>}
   </div>
 </div><MobileBottomNav active="account" /></main>
}
