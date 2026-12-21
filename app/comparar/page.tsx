"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { simulationStatusLabel, type SavedSimulationRecord } from "../../lib/simulation-record";
import { comparisonMoney, compareOfficialScenarios, officialComparisonEligible } from "../../lib/official-comparison";
import MobileBottomNav from "../components/MobileBottomNav";

const br = (n: number | null) => n === null ? "A validar" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PAGE_SIZE = 100;
const selectColumns = "id,name,input,result,created_at,server_execution";
type View = "loading" | "locked" | "ready" | "error";
type ComparisonRow = ReturnType<typeof compareOfficialScenarios>[number];

export default function Comparar() {
  const [view, setView] = useState<View>("loading");
  const [items, setItems] = useState<SavedSimulationRecord[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const owner = useRef<string | null>(null);
  const moreInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const deadline = new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("Tempo limite excedido.")), { once: true }));
    setView("loading");
    setError("");
    setItems([]);
    setSelected([]);
    owner.current = null;
    async function load() {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!active || controller.signal.aborted) return;
      if (!user && (!authError || authError.name === "AuthSessionMissingError" || authError.status === 401 || authError.status === 403)) { location.href = "/auth?mode=login"; return; }
      if (authError || !user) throw new Error("Não foi possível validar sua sessão.");
      const { data: profile, error: profileError } = await supabase.from("profiles").select("plan").eq("id", user.id).abortSignal(controller.signal).maybeSingle();
      if (!active || controller.signal.aborted) return;
      if (profileError) throw new Error("Não foi possível consultar seu plano.");
      if (String(profile?.plan || "FREE").toUpperCase() !== "PRO") { setView("locked"); return; }
      const { data, error: listError } = await supabase.from("simulations").select(selectColumns).eq("user_id", user.id)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, PAGE_SIZE - 1).abortSignal(controller.signal);
      if (!active || controller.signal.aborted) return;
      if (listError) throw new Error("Não foi possível consultar seu histórico.");
      const records = (data || []) as SavedSimulationRecord[];
      const eligible = records.filter(officialComparisonEligible);
      owner.current = user.id;
      setItems(eligible);
      setSelected(eligible.slice(0, 2).map(x => x.id));
      setOffset(records.length);
      setHasMore(records.length === PAGE_SIZE);
      setView("ready");
    }
    Promise.race([load(), deadline]).catch(() => {
      if (active) { setError("Comparador temporariamente indisponível. Tente novamente."); setView("error"); }
    }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); owner.current = null; };
  }, [retry]);

  async function loadMore() {
    const userId = owner.current;
    if (!userId || moreInFlight.current || !hasMore) return;
    moreInFlight.current = true;
    setLoadingMore(true); setError("");
    try {
      const { data, error } = await supabase.from("simulations").select(selectColumns).eq("user_id", userId)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE - 1)
        .abortSignal(AbortSignal.timeout(12000));
      if (error) throw error;
      if (owner.current !== userId) return;
      const records = (data || []) as SavedSimulationRecord[];
      setItems(current => [...current, ...records.filter(officialComparisonEligible)].filter((x, i, all) => all.findIndex(y => y.id === x.id) === i));
      setOffset(offset + records.length); setHasMore(records.length === PAGE_SIZE);
    } catch {
      if (owner.current === userId) setError("Não foi possível carregar mais cenários. Tente novamente.");
    } finally { moreInFlight.current = false; setLoadingMore(false); }
  }

  const rows = useMemo(() => {
    try { return selected.length >= 2 ? compareOfficialScenarios(items.filter(x => selected.includes(x.id))) : []; }
    catch { return []; }
  }, [items, selected]);

  if (view === "loading") return <main className="productLoading" role="status">Carregando comparador...</main>;
  if (view === "error") return <main className="productContentPage"><div className="productLocked" role="alert"><h1>Comparador indisponível</h1><p>{error}</p><div className="productPageActions"><button onClick={() => setRetry(x => x + 1)} className="primaryBtn">Tentar novamente</button><a href="/dashboard" className="secondaryBtn">Meu painel</a></div></div></main>;
  if (view === "locked") return <main className="productContentPage"><div className="productLocked"><small className="productEyebrow">RECURSO PRO</small><h1 className="productPageTitle">Comparador de cenários</h1><p className="accountIntro">Compare cenários salvos usando os resultados calculados pelo motor homologado.</p><a href="/upgrade" className="primaryBtn">Conhecer o PRO</a></div></main>;

  const toggle = (id: string) => setSelected(current => current.includes(id) ? current.filter(x => x !== id) : current.length < 4 ? [...current, id] : current);
  const bestGross = rows[0];
  const bestNet = rows.length >= 2 && rows.every(x => x.economicNetCostBrl !== null) ? [...rows].sort((a,b) => a.economicNetCostBrl! - b.economicNetCostBrl!)[0] : null;
  const metrics: [string, (x: ComparisonRow) => string][] = [
    ["Status", x => simulationStatusLabel(x.status)],
    ["Itens", x => String(x.itemCount)],
    ["Quantidade total", x => x.quantity === null ? "A validar" : x.quantity.toLocaleString("pt-BR")],
    ["Mercadorias", x => br(x.merchandiseBrl)],
    ["Valor aduaneiro", x => br(x.customsValueBrl)],
    ["Tributos de importação", x => br(x.importTaxesBrl)],
    ["Defesa comercial", x => br(x.defenseCommercialBrl)],
    ["Economia ICMS-importação", x => br(x.icmsImportSavingsBrl)],
    ["Desembolso bruto", x => br(x.grossDisbursementBrl)],
    ["Créditos recuperáveis", x => br(x.recoverableCreditsBrl)],
    ["Custo econômico líquido", x => br(x.economicNetCostBrl)],
    ["Receita na margem alvo", x => br(x.targetRevenueBrl)],
    ["Lucro estimado", x => br(x.estimatedProfitBrl)],
  ];
  return <main className="productContentPage"><div className="productContentShell wide">
    <div className="comparisonTitleRow"><div>
      <a href="/dashboard" className="accountBack">← Meu painel</a>
      <h1 className="productPageTitle">Comparar cenários</h1>
      <p className="productLead">Selecione de 2 a 4 simulações oficiais calculadas. O comparador preserva os resultados e alertas salvos, sem recalcular tributos.</p>
    </div><a href="/simulacao-v2" className="primaryBtn comparisonNewAction">Nova simulação</a></div>
    {error && <p role="alert" style={{color:"#b00020"}}>{error}</p>}
    {items.length < 2 ? <div className="productLocked"><h2>Faltam cenários salvos.</h2><p>Salve pelo menos duas simulações oficiais calculadas. Registros legados e resultados bloqueados ou pendentes não entram na comparação.</p><a href="/simulacao-v2" className="primaryBtn">Criar simulação</a></div> : <>
      <div className="productChoiceList">{items.map(x => <label key={x.id} className="productChoice">
        <input type="checkbox" checked={selected.includes(x.id)} disabled={selected.length === 4 && !selected.includes(x.id)} onChange={() => toggle(x.id)}/>
        <span><b>{x.name || "Simulação"}</b><small style={{display:"block",color:"#777",marginTop:3}}>{new Date(x.created_at).toLocaleString("pt-BR")} · {simulationStatusLabel(x.result.status)}</small></span>
        <strong style={{marginLeft:"auto"}}>{br(comparisonMoney(x.result.summary?.grossDisbursementBrl ?? x.result.summary?.landedCostBrl))}</strong>
      </label>)}</div>
      <p role="status">{selected.length}/4 cenários selecionados{selected.length < 2 ? " · Selecione pelo menos dois cenários." : ""}</p>
      {rows.length >= 2 && <div className="productComparison">
        <div className="productComparisonHighlight"><b>Menor desembolso bruto: {bestGross.name}</b><div style={{fontSize:24,fontWeight:900,marginTop:4}}>{br(bestGross.grossDisbursementBrl)}</div>
        {bestNet && <p><b>Menor custo econômico líquido: {bestNet.name}</b> · {br(bestNet.economicNetCostBrl)}</p>}
        {!bestNet && <p>O menor custo econômico líquido não pode ser determinado enquanto houver créditos ou custos a validar.</p>}
        <p>Compare quantidades, composição, data e tratamentos fiscais antes de concluir que existe economia. Menor valor total não significa necessariamente menor custo unitário.</p></div>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:600}}><thead><tr><th style={th}>Indicador</th>{rows.map(x => <th key={x.id} style={th}>{x.name}</th>)}</tr></thead><tbody>
          {metrics.map(([label,fn]) => <tr key={label}><td style={td}><b>{label}</b></td>{rows.map(x => <td key={x.id} style={{...td,textAlign:"right"}}>{fn(x)}</td>)}</tr>)}
        </tbody></table></div>
        {rows.some(x => x.attentionPoints.length) && <section style={{padding:16}}><h2>Pontos de atenção dos cenários</h2>{rows.filter(x => x.attentionPoints.length).map(x => <details key={x.id}><summary>{x.name} · {x.attentionPoints.length} ponto(s)</summary><ul>{x.attentionPoints.map((point,i) => <li key={i}>{point}</li>)}</ul></details>)}</section>}
      </div>}
    </>}
    {hasMore && <button className="secondaryBtn" disabled={loadingMore} onClick={loadMore}>{loadingMore ? "Carregando..." : "Carregar mais cenários"}</button>}
  </div><MobileBottomNav active="compare"/></main>;
}

const th: React.CSSProperties = {textAlign:"left",padding:10,borderBottom:"1px solid #ddd",fontSize:13,color:"#666"};
const td: React.CSSProperties = {padding:11,borderBottom:"1px solid #eee"};
