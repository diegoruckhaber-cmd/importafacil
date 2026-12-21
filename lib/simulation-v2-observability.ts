import { BRAZILIAN_UFS } from "./state-jurisdiction-registry.ts";
import { safeSupportTrace } from "./support-reference.ts";

export type SimulationV2Telemetry = {
  event: "simulation_v2.completed" | "simulation_v2.failed";
  contract: "importafacil-simulation-v2";
  status: string;
  durationMs: number;
  itemCount: number;
  destinationUf?: string;
  issueCodes: string[];
  engine?: string;
  federalEngine?: string;
  deploymentSha?: string;
  traceId?: string;
  httpStatus?: number;
};

const STATUSES = new Set(["calculated", "alert", "requires_input", "blocked", "unsupported"]);
const ISSUE_CODES = new Set([
  "federal_unsupported", "federal_requires_input", "federal_attention",
  "invalid_date", "tax_regime_2027_not_homologated", "state_jurisdiction_unsupported",
  "state_scope_unsupported", "state_rule_blocked", "state_rule_requires_input",
  "defense_commercial_requires_input", "defense_commercial_identified", "calculation_attention",
  "operation_requires_input", "operation_blocked",
]);
const UFS = new Set<string>(BRAZILIAN_UFS);
function knownUf(value: unknown) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toUpperCase();
  return UFS.has(normalized) ? normalized : undefined;
}
function issueCodesFor(result: any): string[] {
  const issues = Array.isArray(result?.issues) ? result.issues : [];
  return [...new Set<string>(issues.map((issue: any) => typeof issue?.code === "string" && ISSUE_CODES.has(issue.code) ? issue.code : "unknown_issue"))];
}

export function buildSimulationV2Telemetry(args: {
  result?: any;
  input?: any;
  startedAtMs: number;
  error?: unknown;
  rejectionCode?: "invalid_json" | "invalid_contract";
  traceId?: string;
  httpStatus?: number;
}): SimulationV2Telemetry {
  const result = args.result;
  const input = args.input;
  const failed = Object.prototype.hasOwnProperty.call(args, "error");
  const rejected = args.rejectionCode === "invalid_json" || args.rejectionCode === "invalid_contract";
  const issueCodes = rejected ? [args.rejectionCode!] : failed ? ["unhandled_simulation_error"] : issueCodesFor(result);
  const status = rejected ? "blocked" : failed ? "error" : STATUSES.has(result?.status) ? result.status : "unknown";
  return {
    event: failed && !rejected ? "simulation_v2.failed" : "simulation_v2.completed",
    contract: "importafacil-simulation-v2",
    status,
    durationMs: Number.isFinite(args.startedAtMs) ? Math.max(0, Date.now() - args.startedAtMs) : 0,
    itemCount: Array.isArray(input?.items) ? input.items.length : 0,
    destinationUf: knownUf(input?.destinationUf),
    issueCodes,
    engine: result?.engine === "unified-multi-item-v1" ? result.engine : undefined,
    federalEngine: result?.federalEngine === "authoritative-federal-v2" ? result.federalEngine : undefined,
    deploymentSha: process.env.VERCEL_GIT_COMMIT_SHA || undefined,
    traceId: safeSupportTrace(args.traceId),
    httpStatus: Number.isInteger(args.httpStatus) && args.httpStatus! >= 100 && args.httpStatus! <= 599 ? args.httpStatus : undefined,
  };
}

export function emitSimulationV2Telemetry(payload: SimulationV2Telemetry) {
  // Normal fiscal blocks/unsupported rules are not outages. Only unexpected
  // engine exceptions are error-level events; no raw request or error details.
  const serialized = JSON.stringify({ source: "importafacil", ...payload });
  if (payload.event === "simulation_v2.failed") console.error(serialized);
  else if (["requires_input", "alert", "blocked", "unsupported", "unknown"].includes(payload.status)) console.warn(serialized);
  else console.info(serialized);
}
