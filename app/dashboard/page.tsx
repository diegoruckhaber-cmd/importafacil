"use client";

import type { CSSProperties } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  buildDashboardInsights,
  dashboardFreeHistory,
  dashboardOfficialCount,
  FREE_OFFICIAL_LIMIT,
  filterDashboardRecords,
  type DashboardStatusFilter,
} from "../../lib/dashboard-insights";
import {
  savedSimulationKind,
  savedSimulationStatus,
  savedSimulationTotal,
  type SavedSimulationRecord,
} from "../../lib/simulation-record";
import { supabase } from "../../lib/supabase";
import { withSupportReference } from "../../lib/support-reference";
import MobileBottomNav from "../components/MobileBottomNav";

const br = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const kindLabel = { v2: "Simulação", sc: "Operação SC", legacy: "Legado" };
const statusLabel: Record<string, string> = {
  calculated: "Calculado",
  alert: "Com alerta",
  requires_input: "Requer validação",
  blocked: "Bloqueado",
  unsupported: "Não suportado",
};
const statusFilters: Array<{ value: DashboardStatusFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "calculated", label: "Calculados" },
  { value: "alert", label: "Alertas" },
  { value: "requires_input", label: "Requer validação" },
  { value: "blocked", label: "Bloqueados" },
  { value: "unsupported", label: "Não suportados" },
];

export default function Dashboard() {
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("FREE");
  const [subscriptionStatus, setSubscriptionStatus] = useState("none");
  const [currentPeriodEnd, setCurrentPeriodEnd] = useState<string | null>(null);
  const [items, setItems] = useState<SavedSimulationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [officialCount, setOfficialCount] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<DashboardStatusFilter>("all");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const deadline = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => reject(new Error("A consulta excedeu o tempo limite. Tente novamente.")), { once: true });
    });
    const timer = window.setTimeout(() => controller.abort(), 12000);
    setLoading(true);
    setLoadError("");
    setOfficialCount(null);
    setItems([]);
    setHasMore(false);
    setNextOffset(0);
    async function loadHistory() {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw new Error("Não foi possível validar sua sessão. Tente novamente.");
      if (!active || controller.signal.aborted) return;
      const user = session?.user;
      if (!user || !session?.access_token) {
        location.href = "/auth";
        return;
      }
      setEmail(user.email || "");
      setAccountId(user.id);

      const [subscriptionResponse, simulationsResponse] = await Promise.all([
        fetch("/api/subscription", {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: controller.signal,
        }),
        fetch("/api/simulations?offset=0&limit=100", {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: controller.signal,
        }),
      ]);
      if (!active || controller.signal.aborted) return;
      if (!simulationsResponse.ok) throw new Error(withSupportReference("Não foi possível consultar o histórico. Tente novamente.", simulationsResponse.headers));
      const history = await simulationsResponse.json();
      if (!Array.isArray(history.simulations) || typeof history.hasMore !== "boolean" || !Number.isSafeInteger(history.nextOffset) || history.nextOffset < 0) {
        throw new Error(withSupportReference("Resposta de histórico inválida. Tente novamente.", simulationsResponse.headers));
      }

      let resolvedPlan = "FREE";
      let resolvedStatus = "none";
      if (subscriptionResponse.ok) {
        const subscription = await subscriptionResponse.json();
        resolvedPlan = String(subscription.plan || "FREE").toUpperCase();
        resolvedStatus = String(subscription.status || "none");
        if (!active || controller.signal.aborted) return;
        setCurrentPeriodEnd(subscription.currentPeriodEnd || null);
      } else {
        const { data: profile, error: profileError } = await supabase.from("profiles").select("plan")
          .eq("id", user.id).abortSignal(controller.signal).maybeSingle();
        if (profileError || !profile?.plan) throw new Error("Não foi possível consultar seu plano. Tente novamente.");
        resolvedPlan = String(profile.plan).toUpperCase();
      }
      if (!active || controller.signal.aborted) return;
      setPlan(resolvedPlan);
      setSubscriptionStatus(resolvedStatus);

      const records = history.simulations as SavedSimulationRecord[];
      setItems(records);
      setHasMore(history.hasMore);
      setNextOffset(history.nextOffset);
      setOfficialCount(dashboardOfficialCount(records, typeof history.officialCount === "number" ? history.officialCount : null, !history.hasMore));
      const params = new URLSearchParams(window.location.search);
      if (params.get("checkout") === "success") {
        const confirmed = resolvedPlan === "PRO" && ["active", "trialing"].includes(resolvedStatus);
        setNotice(confirmed
          ? "Assinatura PRO ativada com sucesso. Seu acesso já está liberado."
          : "Pagamento recebido. Estamos concluindo a confirmação da assinatura com a Stripe.");
      }
      if (params.get("checkout") === "cancelled") {
        setNotice("Checkout cancelado. Nenhuma alteração foi feita na sua conta.");
      }
    }
    Promise.race([loadHistory(), deadline]).catch((error) => {
      if (active) setLoadError(controller.signal.aborted
        ? "A consulta excedeu o tempo limite. Tente novamente."
        : error instanceof Error ? error.message : "Não foi possível carregar seu histórico.");
    }).finally(() => {
      clearTimeout(timer);
      if (active) setLoading(false);
    });
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [reloadKey]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session?.access_token || session.user.id !== accountId) throw new Error("Sua sessão expirou. Atualize a página.");
      const response = await fetch(`/api/simulations?offset=${nextOffset}&limit=100`, {
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error(withSupportReference("Não foi possível carregar mais simulações. Tente novamente.", response.headers));
      const data = await response.json();
      if (!Array.isArray(data.simulations) || typeof data.hasMore !== "boolean" || !Number.isSafeInteger(data.nextOffset) || data.nextOffset <= nextOffset) throw new Error(withSupportReference("Resposta de histórico inválida. Tente novamente.", response.headers));
      setItems(current => [...current, ...data.simulations as SavedSimulationRecord[]].filter((x, i, all) => all.findIndex(y => y.id === x.id) === i));
      setHasMore(data.hasMore);
      setNextOffset(data.nextOffset);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível carregar mais simulações. Tente novamente."); }
    finally { setLoadingMore(false); }
  }

  async function logout() {
    await supabase.auth.signOut();
    location.href = "/";
  }

  const isFree = !["PRO", "BUSINESS"].includes(plan.toUpperCase());
  const planVisible = isFree ? dashboardFreeHistory(items) : items;
  const insights = useMemo(() => buildDashboardInsights(planVisible), [planVisible]);
  const shown = useMemo(
    () => filterDashboardRecords(planVisible, { query, status: statusFilter }),
    [planVisible, query, statusFilter],
  );
  const periodLabel = currentPeriodEnd ? new Date(currentPeriodEnd).toLocaleDateString("pt-BR") : null;
  const accountLabel = email;
  const historyText = isFree
    ? "Seu plano gratuito inclui até 3 simulações oficiais salvas. Registros legados não consomem esse limite."
    : "Histórico completo das suas simulações." + (periodLabel ? " Período atual até " + periodLabel + "." : "");

  return (
    <main className="dashboardPage">
      <header className="productTopbar" data-product-nav="dashboard">
        <div className="wrap productNav">
          <a className="logo" href="/">ImportaFácil</a>
          <div className="productNavLinks">
            <a href="/simulacao-v2">Nova simulação</a>
            <a href="/comparar">Comparar</a>
            <a className="navCta" href="/upgrade">PRO</a>
            <span className="productAccount">{accountLabel}</span>
            <button className="productLogout" onClick={logout}>Sair</button>
          </div>
        </div>
      </header>

      <section className="dashboardShell">
        {notice && <div style={noticeStyle} role="status" aria-live="polite">{notice}</div>}

        <div className="dashboardHero">
          <div>
            <small style={{ letterSpacing: 1, color: "#777" }}>MINHA CONTA</small>
            <h1 style={{ fontSize: 42, margin: "8px 0" }}>Painel de simulações</h1>
            <p style={{ color: "#666", marginBottom: 0 }}>{historyText}</p>
          </div>
          <div className="dashboardActions">
            {!isFree && <a href="/comparar" style={secondary}>Comparar cenários</a>}
            {!isFree && insights.latestV2Id && <a href={"/relatorio?id=" + insights.latestV2Id} style={secondary}>Relatório mais recente</a>}
            {isFree && <a href="/upgrade" style={primary}>Assinar PRO</a>}
            {!isFree && <a href="/upgrade" style={secondary}>Minha assinatura</a>}
            <a href="/pilot" style={secondary}>Avaliar piloto</a>
            <a href="/feedback?from=/dashboard" style={secondary}>Enviar feedback</a>
            <a href="/simulacao-v2" style={primary}>Nova simulação</a>
          </div>
        </div>

        {!loading && !loadError && (
          <div style={metricGrid}>
            <Metric label="Simulações visíveis" value={String(insights.totalSaved)} detail="inclui registros antigos exibidos" />
            <Metric label="Simulações oficiais" value={officialCount === null ? "—" : isFree ? `${officialCount}/${FREE_OFFICIAL_LIMIT}` : String(officialCount)} detail={officialCount === null ? "cota não confirmada" : isFree ? "limite FREE; legados não contam" : "resultados oficiais salvos"} />
            <Metric label="Pontos de atenção" value={String(insights.attentionCount)} detail="alerta, validação ou bloqueio" />
            <Metric label="Último custo salvo" value={insights.latestId ? br(insights.latestCostBrl) : "—"} detail="resultado salvo, sem novo cálculo" />
          </div>
        )}

        <div className="dashboardFilters">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
            <label style={label}>
              Buscar nas simulações carregadas
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nome, cenário ou UF"
                style={input}
              />
            </label>
            <label style={label}>
              Status da simulação
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as DashboardStatusFilter)} style={input}>
                {statusFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
              </select>
            </label>
          </div>
          <small style={{ display: "block", color: "#777", marginTop: 10 }}>
            Os filtros atuam apenas sobre os resultados salvos. Nenhum tributo é recalculado no painel.
          </small>
        </div>

        {loading ? (
          <div className="dashboardLoading" role="status" aria-live="polite"><span aria-hidden="true" />Carregando suas simulações...</div>
        ) : loadError ? (
          <div style={empty} role="alert">
            <h2>Histórico temporariamente indisponível.</h2>
            <p>{loadError}</p>
            <button onClick={() => setReloadKey(key => key + 1)} style={secondaryButton}>Tentar novamente</button>
          </div>
        ) : planVisible.length === 0 ? (
          <div style={empty}>
            <h2>Seu histórico está vazio.</h2>
            <p style={{ color: "#666" }}>Faça uma simulação e salve o resultado para começar.</p>
            <a href="/simulacao-v2" style={primary}>Criar primeira simulação</a>
          </div>
        ) : shown.length === 0 ? (
          <div style={empty}>
            <h2>Nenhuma simulação corresponde aos filtros.</h2>
            <p style={{ color: "#666" }}>Ajuste a busca ou selecione outro status.</p>
            <button onClick={() => { setQuery(""); setStatusFilter("all"); }} style={secondaryButton}>Limpar filtros</button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {shown.map((record) => {
              const kind = savedSimulationKind(record);
              const status = savedSimulationStatus(record);
              const destinationUf = String(record.input?.destinationUf || record.result?.operation?.destinationUf || "").toUpperCase();
              return (
                <article key={record.id} className="dashboardRow" style={row}>
                  <a href={"/simulacao/" + record.id} style={{ textDecoration: "none", color: "inherit", flex: 1, minWidth: 240 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <b>{record.name || "Simulação de importação"}</b>
                      <span style={pill}>{kindLabel[kind]}</span>
                      {kind === "v2" && <span style={statusPill(status)}>{statusLabel[status] || status}</span>}
                      {destinationUf && <span style={pill}>UF {destinationUf}</span>}
                    </div>
                    <small style={{ display: "block", color: "#888", marginTop: 6 }}>{new Date(record.created_at).toLocaleString("pt-BR")}</small>
                    <small style={{ display: "block", color: "#3657d6", marginTop: 9, fontWeight: 800 }}>Abrir snapshot →</small>
                  </a>
                  <div style={{ textAlign: "right", minWidth: 170 }}>
                    <small style={{ color: "#888" }}>Desembolso bruto estimado</small>
                    <div style={{ fontWeight: 900, fontSize: 20 }}>{br(savedSimulationTotal(record))}</div>
                    {!isFree && kind === "v2" && (
                      <a href={"/relatorio?id=" + record.id} style={{ fontSize: 12, color: "#315fe2", fontWeight: 700 }}>Relatório</a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!loading && !loadError && isFree && officialCount !== null && officialCount >= FREE_OFFICIAL_LIMIT && (
          <div style={{ marginTop: 18, padding: 18, borderRadius: 14, background: "#fff7df", border: "1px solid #ead9a3" }}>
            Você atingiu o limite de 3 simulações oficiais salvas no plano FREE. <a href="/upgrade" style={{ fontWeight: 800, color: "#315fe2" }}>Assinar PRO</a> libera o histórico completo, comparação e relatórios.
          </div>
        )}
        {!loading && !loadError && !isFree && hasMore && <button disabled={loadingMore} onClick={loadMore}>{loadingMore ? "Carregando..." : "Carregar mais simulações"}</button>}
      </section>
      <MobileBottomNav active="history" />
    </main>
  );
}

function Metric({ label: metricLabel, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="dashboardMetric" style={metric}>
      <small style={{ color: "#777" }}>{metricLabel}</small>
      <div style={{ fontSize: 25, fontWeight: 900, margin: "6px 0" }}>{value}</div>
      <small style={{ color: "#888" }}>{detail}</small>
    </div>
  );
}

function statusPill(status: string): CSSProperties {
  const warning = ["alert", "requires_input"].includes(status);
  const blocked = ["blocked", "unsupported"].includes(status);
  return {
    ...pill,
    background: blocked ? "#fff0f0" : warning ? "#fff6df" : "#eef8f0",
    color: blocked ? "#a61b1b" : warning ? "#8b5a00" : "#176c43",
  };
}

const primary: CSSProperties = { padding: "12px 16px", background: "#2b65f7", color: "white", borderRadius: 10, textDecoration: "none", fontWeight: 800, display: "inline-block" };
const secondary: CSSProperties = { padding: "11px 15px", border: "1px solid #c8d7ff", color: "#2443a8", background: "#eef2ff", borderRadius: 10, textDecoration: "none", fontWeight: 700, display: "inline-block" };
const secondaryButton: CSSProperties = { ...secondary, background: "white", cursor: "pointer" };
const empty: CSSProperties = { background: "white", border: "1px solid #e4e7ec", borderRadius: 18, padding: 40 };
const row: CSSProperties = { background: "white", border: "1px solid #e4e7ec", borderRadius: 16, padding: 20, display: "flex", justifyContent: "space-between", gap: 20, alignItems: "center", flexWrap: "wrap" };
const pill: CSSProperties = { fontSize: 11, padding: "4px 7px", background: "#f2f4f7", borderRadius: 999, color: "#555", fontWeight: 700 };
const metricGrid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 };
const metric: CSSProperties = { background: "white", border: "1px solid #e4e7ec", borderRadius: 16, padding: 18 };
const noticeStyle: CSSProperties = { marginBottom: 20, padding: 14, borderRadius: 12, background: "#eef6ff", border: "1px solid #cfe3ff", color: "#174a7e" };
const label: CSSProperties = { display: "grid", gap: 7, fontSize: 13, fontWeight: 700, color: "#555" };
const input: CSSProperties = { width: "100%", boxSizing: "border-box", padding: "11px 12px", border: "1px solid #d8d8d2", borderRadius: 10, background: "white", fontSize: 14 };
