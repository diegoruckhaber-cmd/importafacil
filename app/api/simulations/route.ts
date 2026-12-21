import { assessImportTaxDate, importTaxDateMessage, currentBrazilCalendarDate } from "../../../lib/import-tax-period.ts";
import { NextResponse } from "next/server.js";
import { createClient } from "@supabase/supabase-js";
import { executeOfficialSimulationV2 } from "../../../lib/server-simulation-v2.ts";
import { persistOfficialSimulation, SimulationPersistenceError } from "../../../lib/server-simulation-persistence.ts";
import { createOperationalRequest, type OperationalRequest } from "../../../lib/operational-request.ts";
import { calculateUnifiedImportSimulation } from "../../../lib/unified-import-simulation.ts";
import { normalizeSCRequest } from "../../../lib/sc-request.ts";
import { calculate, type SimulationInput } from "../../../lib/calculator.ts";

function clientForToken(accessToken: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabasePublishableKey) return null;
  return createClient(supabaseUrl, supabasePublishableKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function authenticatedClient(req: Request) {
  const authorization = req.headers.get("authorization");
  const accessToken = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!accessToken) return { error: NextResponse.json({ error: "Faça login para salvar a simulação." }, { status: 401 }) };
  const supabase = clientForToken(accessToken);
  if (!supabase) return { error: NextResponse.json({ error: "Autenticação do ambiente não está configurada." }, { status: 503 }) };
  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
  if (userError && (userError.name === "AuthRetryableFetchError" || (userError.status ?? 0) >= 500)) return { error: NextResponse.json({ error: "Serviço de autenticação temporariamente indisponível. Tente novamente." }, { status: 503 }) };
  if (userError || !userData.user) return { error: NextResponse.json({ error: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  return { supabase, user: userData.user };
}

type Authenticated = {
  supabase: NonNullable<ReturnType<typeof clientForToken>>;
  user: { id: string };
};

type Mode = "v2" | "sc" | "legacy";

async function persistCalculatedRecord(auth: Authenticated, name: string, input: unknown, result: unknown, requestId: string | undefined, mode: Mode, monitor: OperationalRequest): Promise<NextResponse> {
  const saved = await persistOfficialSimulation(auth.user.id, name, input, result, requestId, mode);
  if (saved.limited) return monitor.finish(NextResponse.json({ error: "Você atingiu o limite de 3 simulações do plano FREE. Exclua uma simulação do histórico ou conheça o PRO." }, { status: 403 }), { reasonCode: "quota_reached", mode });
  return monitor.finish(NextResponse.json({ ...saved, persistence: "saved", ...(mode === "legacy" ? { status: "calculated" } : {}) }), { outcome: saved.replayed ? "duplicate" : "success", mode });
}

export async function POST(req: Request) {
  const monitor = createOperationalRequest("simulation.snapshot");
  let mode: Mode | undefined;
  let phase: "request" | "auth" | "calculation" = "request";
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return monitor.finish(NextResponse.json({ error: "Dados de simulação inválidos." }, { status: 400 }), { reasonCode: "invalid_request" });
    }
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 200) : "Nova simulação";
    phase = "auth";
    const auth = await authenticatedClient(req);
    if ("error" in auth) return monitor.finish(auth.error!, { reasonCode: auth.error!.status >= 500 ? "auth_unavailable" : "auth_required_or_expired" });
    const authenticated: Authenticated = { supabase: auth.supabase, user: { id: auth.user.id } };

    phase = "request";
    if (body.mode !== undefined && !["v2", "sc", "legacy"].includes(body.mode)) {
      return monitor.finish(NextResponse.json({ error: "Modo de simulação inválido." }, { status: 400 }), { reasonCode: "invalid_mode" });
    }
    mode = body.mode ?? "legacy";
    const operationDate = body.mode === "v2" || body.mode === "sc" ? body.input?.date ?? (body.mode === "sc" ? body.input?.importDate : undefined) : body.input?.date ?? body.input?.importDate ?? currentBrazilCalendarDate();
    const dateStatus = assessImportTaxDate(operationDate);
    if (dateStatus !== "supported") return monitor.finish(NextResponse.json({ error: importTaxDateMessage(dateStatus), code: dateStatus }, { status: 400 }), { reasonCode: dateStatus, mode });
    const requestId = body.requestId;
    if (requestId !== undefined && (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))) {
      return monitor.finish(NextResponse.json({ error: "Identificador de salvamento inválido." }, { status: 400 }), { reasonCode: "invalid_idempotency_key", mode });
    }

    if (body.mode === "v2") {
      if (!body.input || !Array.isArray(body.input.items)) {
        return monitor.finish(NextResponse.json({ error: "Contrato importafacil-simulation-v2 inválido." }, { status: 400 }), { reasonCode: "invalid_contract", mode });
      }
      phase = "calculation";
      return await persistCalculatedRecord(authenticated, name, body.input, executeOfficialSimulationV2(body.input), requestId, "v2", monitor);
    }

    if (body.mode === "sc") {
      if (!body.input) {
        return monitor.finish(NextResponse.json({ error: "Dados da operação SC inválidos." }, { status: 400 }), { reasonCode: "invalid_contract", mode });
      }
      phase = "calculation";
      return await persistCalculatedRecord(authenticated, name, body.input, calculateUnifiedImportSimulation(normalizeSCRequest(body.input)), requestId, "sc", monitor);
    }

    const input: SimulationInput = body.input;
    if (!input || input.quantity <= 0 || input.fx <= 0) {
      return monitor.finish(NextResponse.json({ error: "Dados de simulação inválidos." }, { status: 400 }), { reasonCode: "invalid_input", mode });
    }

    phase = "calculation";
    const result = calculate(input);
    return await persistCalculatedRecord(authenticated, name, input, result, requestId, "legacy", monitor);
  } catch (error) {
    if (error instanceof SimulationPersistenceError) {
      const timeout = error.code === "persistence_timeout";
      const status = timeout ? 504 : error.code === "idempotency_conflict" ? 409 : error.code === "persistence_invalid_response" ? 502 : 503;
      return monitor.finish(NextResponse.json({
        error: timeout ? "O salvamento demorou mais que o esperado. Confira o histórico antes de repetir." : error.message,
        code: error.code,
      }, { status }), { reasonCode: error.code, mode });
    }
    if (phase === "auth") {
      return monitor.finish(NextResponse.json({ error: "Serviço de autenticação temporariamente indisponível. Tente novamente." }, { status: 503 }), { reasonCode: "auth_unavailable", mode });
    }
    if (phase === "request") {
      return monitor.finish(NextResponse.json({ error: "Dados de simulação inválidos." }, { status: 400 }), { reasonCode: "invalid_request", mode });
    }
    // Preserve actionable engine validation for the requester; never include it in logs.
    const message = error instanceof Error ? error.message : "Não foi possível processar a simulação.";
    return monitor.finish(NextResponse.json({ error: message }, { status: 400 }), { outcome: "failed", reasonCode: "calculation_failed", mode });
  }
}

export async function GET(req: Request) {
  const monitor = createOperationalRequest("simulation.history");
  let phase: "auth" | "history" = "auth";
  try {
    const auth = await authenticatedClient(req);
    if ("error" in auth) return monitor.finish(auth.error!, { reasonCode: auth.error!.status >= 500 ? "auth_unavailable" : "auth_required_or_expired" });

    phase = "history";
    const parameters = new URL(req.url).searchParams;
    const offset = Number(parameters.get("offset") || 0);
    const limit = Number(parameters.get("limit") || 50);
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return monitor.finish(NextResponse.json({ error: "Paginação inválida." }, { status: 400 }), { reasonCode: "invalid_pagination" });
    }
    const [history, quota] = await Promise.all([
      auth.supabase.from("simulations").select("id, name, input, result, created_at, server_execution").eq("user_id", auth.user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + limit),
      offset === 0 ? auth.supabase.from("simulations").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id).not("server_execution", "is", null) : Promise.resolve(null),
    ]);
    if (history.error) return monitor.finish(NextResponse.json({ error: "Não foi possível consultar as simulações." }, { status: 500 }), { reasonCode: "history_lookup_failed" });
    const data = history.data ?? [];
    const officialCount = quota && !quota.error && typeof quota.count === "number" ? quota.count : null;
    return monitor.finish(NextResponse.json({ simulations: data.slice(0, limit), hasMore: data.length > limit, nextOffset: offset + limit, officialCount }), { reasonCode: offset === 0 && officialCount === null ? "quota_count_unavailable" : undefined });
  } catch {
    return monitor.finish(NextResponse.json({ error: "Não foi possível consultar as simulações." }, { status: phase === "auth" ? 503 : 500 }), { reasonCode: phase === "auth" ? "auth_unavailable" : "history_lookup_failed" });
  }
}
