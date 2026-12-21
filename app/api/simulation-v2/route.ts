import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server.js";
import { type SimulationV2Input } from "../../../lib/simulation-v2.ts";
import { executeOfficialSimulationV2 } from "../../../lib/server-simulation-v2.ts";
import { buildSimulationV2Telemetry, emitSimulationV2Telemetry } from "../../../lib/simulation-v2-observability.ts";
import { SUPPORT_TRACE_HEADER } from "../../../lib/support-reference.ts";

export async function POST(request: Request) {
  const startedAtMs = Date.now();
  const traceId = randomUUID();
  const headers = { "Cache-Control": "no-store", [SUPPORT_TRACE_HEADER]: traceId };
  let body: SimulationV2Input | undefined;
  try {
    body = await request.json() as SimulationV2Input;
  } catch {
    emitSimulationV2Telemetry(buildSimulationV2Telemetry({ startedAtMs, traceId, httpStatus: 400, rejectionCode: "invalid_json" }));
    return NextResponse.json({ contract: "importafacil-simulation-v2", status: "blocked", error: "Dados de simulação inválidos." }, { status: 400, headers });
  }
  if (!body || typeof body !== "object" || !Array.isArray(body.items) || body.items.length === 0) {
    emitSimulationV2Telemetry(buildSimulationV2Telemetry({ input: body, startedAtMs, traceId, httpStatus: 400, rejectionCode: "invalid_contract" }));
    return NextResponse.json({ contract: "importafacil-simulation-v2", status: "blocked", error: "Informe pelo menos um item válido para a simulação." }, { status: 400, headers });
  }
  try {
    const result = executeOfficialSimulationV2(body);
    emitSimulationV2Telemetry(buildSimulationV2Telemetry({ result, input: body, startedAtMs, traceId, httpStatus: 200 }));
    return NextResponse.json(result, { headers });
  } catch (error) {
    emitSimulationV2Telemetry(buildSimulationV2Telemetry({ input: body, startedAtMs, error, traceId, httpStatus: 400 }));
    return NextResponse.json(
      {
        contract: "importafacil-simulation-v2",
        status: "blocked",
        error: error instanceof Error ? error.message : "Não foi possível processar a Simulation V2.",
      },
      { status: 400, headers },
    );
  }
}
