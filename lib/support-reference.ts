// Per-request support reference; never reuse user, subscription or idempotency IDs.
export const SUPPORT_TRACE_HEADER = "x-importafacil-trace-id";
export function safeSupportTrace(value: unknown): string | undefined {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
}
export function withSupportReference(message: string, headers: Pick<Headers, "get">): string {
  const reference = safeSupportTrace(headers.get(SUPPORT_TRACE_HEADER));
  return reference ? message + " Referência de atendimento: " + reference + "." : message;
}
