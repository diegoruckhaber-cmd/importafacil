import { createHash, randomUUID } from "node:crypto";
import { supabaseAdminHeaders, supabaseElevatedKeyFromEnv } from "./supabase-admin.ts";

export type PersistenceFailureCode = "persistence_environment_missing" | "persistence_timeout" | "persistence_unavailable" | "idempotency_conflict" | "persistence_invalid_response";
export class SimulationPersistenceError extends Error {
  readonly code: PersistenceFailureCode;
  constructor(code: PersistenceFailureCode, message: string) {
    super(message);
    this.code = code;
  }
}

export async function persistOfficialSimulation(userId: string, name: string, input: unknown, result: unknown, requestId: string = randomUUID(), mode: "v2" | "sc" | "legacy" = "legacy") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new SimulationPersistenceError("persistence_environment_missing", "Persistência indisponível.");
  const execution = {
    id: randomUUID(),
    source: "official_server",
    executedAt: new Date().toISOString(),
    deploymentCommit: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    inputSha256: createHash("sha256").update(JSON.stringify(input)).digest("hex"),
    resultSha256: createHash("sha256").update(JSON.stringify(result)).digest("hex"),
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${url}/rest/v1/rpc/save_official_simulation_idempotent`, {
      method: "POST",
      headers: { ...supabaseAdminHeaders(supabaseElevatedKeyFromEnv()), "Content-Type": "application/json" },
      body: JSON.stringify({ p_user_id: userId, p_name: name, p_input: input, p_result: result, p_execution: execution, p_request_id: requestId, p_mode: mode }),
      cache: "no-store",
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (controller.signal.aborted) throw new SimulationPersistenceError("persistence_timeout", "Tempo limite excedido ao salvar a simulação.");
    if (!response.ok) {
      if (payload?.code === "P0001" && payload?.message === "simulation_limit_reached") return { limited: true as const };
      if (payload?.code === "P0001" && payload?.message === "idempotency_conflict") throw new SimulationPersistenceError("idempotency_conflict", "A chave de salvamento já foi usada para outra simulação.");
      throw new SimulationPersistenceError("persistence_unavailable", "Não foi possível salvar a execução oficial.");
    }
    const record = Array.isArray(payload) ? payload[0] : null;
    if (!record?.id || !record.execution || !record.result) throw new SimulationPersistenceError("persistence_invalid_response", "Resposta de persistência inválida.");
    return { limited: false as const, id: record.id, createdAt: record.created_at, execution: record.execution, result: record.result, replayed: record.replayed === true };
  } catch (error) {
    if (error instanceof SimulationPersistenceError) throw error;
    if (controller.signal.aborted || (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name))) {
      throw new SimulationPersistenceError("persistence_timeout", "Tempo limite excedido ao salvar a simulação.");
    }
    throw new SimulationPersistenceError("persistence_unavailable", "Não foi possível salvar a execução oficial.");
  } finally {
    clearTimeout(timeout);
  }
}
