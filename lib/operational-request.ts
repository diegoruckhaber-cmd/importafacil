import { randomUUID } from "node:crypto";
import { buildOperationalEvent, emitOperationalEvent, type OperationalEvent } from "./operational-observability.ts";
import { SUPPORT_TRACE_HEADER } from "./support-reference.ts";

type Details = { outcome?: OperationalEvent["outcome"]; reasonCode?: string; mode?: string };

/** Exactly one terminal structured event per request; no caller-supplied correlation IDs. */
export function createOperationalRequest(event: OperationalEvent["event"]) {
  const startedAtMs = Date.now();
  const traceId = randomUUID();
  let finished = false;
  return {
    traceId,
    finish<T extends Response>(response: T, details: Details = {}): T {
      response.headers.set(SUPPORT_TRACE_HEADER, traceId);
      response.headers.set("Cache-Control", "no-store");
      if (!finished) {
        finished = true;
        const outcome = details.outcome ?? (response.status >= 500 ? "failed" : response.status >= 400 ? "rejected" : "success");
        emitOperationalEvent(buildOperationalEvent({
          event, outcome, startedAtMs, traceId, httpStatus: response.status,
          reasonCode: details.reasonCode, mode: details.mode,
        }));
      }
      return response;
    },
  };
}
export type OperationalRequest = ReturnType<typeof createOperationalRequest>;
