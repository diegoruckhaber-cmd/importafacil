import { createHash, randomUUID } from "node:crypto";
import { supabaseAdminHeaders, supabaseElevatedKeyFromEnv } from "./supabase-admin.ts";

export async function persistOfficialSimulation(userId: string, name: string, input: unknown, result: unknown, requestId: string = randomUUID(), mode: "v2" | "sc" | "legacy" = "legacy") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("Persistência indisponível.");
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
  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/rpc/save_official_simulation_idempotent`, {
    method: "POST",
    headers: { ...supabaseAdminHeaders(supabaseElevatedKeyFromEnv()), "Content-Type": "application/json" },
    body: JSON.stringify({ p_user_id: userId, p_name: name, p_input: input, p_result: result, p_execution: execution, p_request_id: requestId, p_mode: mode }),
    cache: "no-store",
    signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("Tempo limite excedido ao salvar a simulação.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (payload.code === "P0001" && payload.message === "simulation_limit_reached") return { limited: true as const };
    if (payload.code === "P0001" && payload.message === "idempotency_conflict") throw new Error("A chave de salvamento já foi usada para outra simulação.");
    throw new Error("Não foi possível salvar a execução oficial.");
  }
  const [record] = await response.json();
  if (!record?.id || !record.execution || !record.result) throw new Error("Resposta de persistência inválida.");
  return { limited: false as const, id: record.id, createdAt: record.created_at, execution: record.execution, result: record.result, replayed: record.replayed === true };
}
