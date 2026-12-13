import { NextResponse } from "next/server";
import { checkDatabaseReadiness } from "../../../../lib/database-readiness";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const ok = await checkDatabaseReadiness();
  // Never return rows, credentials, upstream error details or internal URLs.
  return NextResponse.json({ ok, dependency: "database", status: ok ? "ready" : "unavailable" }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" }
  });
}
