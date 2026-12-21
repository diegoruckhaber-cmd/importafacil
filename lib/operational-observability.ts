import { safeSupportTrace } from "./support-reference.ts";

export const OPERATIONAL_OBSERVABILITY_CONTRACT = "importafacil-operational-observability-v1" as const;

export type OperationalEvent = {
  event:
    | "billing.checkout"
    | "billing.portal"
    | "billing.webhook"
    | "simulation.snapshot"
    | "simulation.history"
    | "billing.subscription"
    | "beta.feedback";
  outcome: "success" | "rejected" | "failed" | "ignored" | "duplicate";
  durationMs: number;
  traceId?: string;
  httpStatus?: number;
  reasonCode?: string;
  mode?: string;
  eventType?: string;
  deploymentSha?: string;
};

const SAFE_TOKEN = /^[a-zA-Z0-9_.:-]{1,80}$/;

function safeToken(value: unknown) {
  const token = String(value ?? "").trim();
  return token && SAFE_TOKEN.test(token) ? token : undefined;
}

export function buildOperationalEvent(input: Omit<OperationalEvent, "durationMs" | "deploymentSha"> & { startedAtMs: number }): OperationalEvent {
  return {
    event: input.event,
    outcome: input.outcome,
    durationMs: Math.max(0, Date.now() - input.startedAtMs),
    traceId: safeSupportTrace(input.traceId),
    httpStatus: Number.isInteger(input.httpStatus) && input.httpStatus! >= 100 && input.httpStatus! <= 599 ? input.httpStatus : undefined,
    reasonCode: safeToken(input.reasonCode),
    mode: safeToken(input.mode),
    eventType: safeToken(input.eventType),
    deploymentSha: process.env.VERCEL_GIT_COMMIT_SHA || undefined,
  };
}

export function emitOperationalEvent(event: OperationalEvent) {
  const serialized = JSON.stringify({
    source: "importafacil",
    contract: OPERATIONAL_OBSERVABILITY_CONTRACT,
    ...event,
  });
  if (event.outcome === "failed") console.error(serialized);
  else if (event.outcome === "rejected" || event.reasonCode === "quota_count_unavailable") console.warn(serialized);
  else console.info(serialized);
}
