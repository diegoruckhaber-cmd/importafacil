import { NextResponse } from "next/server.js";
import { createClient } from "@supabase/supabase-js";
import { createOperationalRequest } from "../../../lib/operational-request.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function userClient(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(req: Request) {
  const monitor = createOperationalRequest("billing.subscription");
  try {
    const authorization = req.headers.get("authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!accessToken) {
      return monitor.finish(NextResponse.json({ error: "Sessão autenticada é obrigatória." }, { status: 401 }), { reasonCode: "auth_required" });
    }

    const supabase = userClient(accessToken);
    if (!supabase) {
      return monitor.finish(NextResponse.json({ error: "Autenticação do ambiente não está configurada." }, { status: 503 }), { reasonCode: "auth_unavailable" });
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError && (userError.name === "AuthRetryableFetchError" || (userError.status ?? 0) >= 500)) {
      return monitor.finish(NextResponse.json({ error: "Serviço de autenticação temporariamente indisponível." }, { status: 503 }), { reasonCode: "auth_unavailable" });
    }
    if (userError || !user) {
      return monitor.finish(NextResponse.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 }), { reasonCode: "session_invalid" });
    }

    const [{ data: profile, error: profileError }, { data: subscription, error: subscriptionError }] = await Promise.all([
      supabase
        .from("profiles")
        .select("plan,subscription_status,current_period_end")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("subscriptions")
        .select("provider,plan,status,current_period_end,created_at,updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (profileError || subscriptionError) {
      return monitor.finish(NextResponse.json({ error: "Não foi possível consultar sua assinatura." }, { status: 500 }), { reasonCode: "subscription_lookup_failed" });
    }

    const plan = String(profile?.plan || subscription?.plan || "FREE").toUpperCase();
    const status = subscription?.status || profile?.subscription_status || (plan === "FREE" ? "none" : "unknown");
    const currentPeriodEnd = subscription?.current_period_end || profile?.current_period_end || null;

    return monitor.finish(NextResponse.json(
      {
        plan,
        status,
        provider: subscription?.provider || (plan === "FREE" ? null : "stripe"),
        currentPeriodEnd,
      },
      { headers: { "Cache-Control": "no-store" } },
    ));
  } catch {
    return monitor.finish(NextResponse.json({ error: "Não foi possível consultar sua assinatura." }, { status: 500 }), { reasonCode: "subscription_lookup_failed" });
  }
}
