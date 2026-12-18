import { createClient } from "@supabase/supabase-js";
import { secureApi, jsonError } from "@/lib/api-security";
import { bearerToken } from "@/lib/listing-security";
import { parseAnalyticsWindow } from "@/lib/telemetry";

export const dynamic = "force-dynamic";
const methods = ["GET", "HEAD"] as const;

async function analytics(request: Request) {
  const token = bearerToken(request);
  if (!token) return jsonError("Sign in required.", 401);

  const window = parseAnalyticsWindow(new URL(request.url).searchParams);
  if (!window.ok) return jsonError(window.error, 400);

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return jsonError("Analytics temporarily unavailable.", 503);

  // Never use the service key here. The RPC uses the caller's authenticated JWT
  // and checks the already-established private.is_admin() database helper.
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return jsonError("Sign in required.", 401);

  const { data, error } = await supabase.rpc("sponsor_ctr_by_neighborhood", {
    p_from: window.from,
    p_to: window.to,
  }).abortSignal(AbortSignal.timeout(5000));
  if (error?.code === "42501") return jsonError("Analytics access denied.", 403);
  if (error?.code === "22023") return jsonError("Invalid reporting window.", 400);
  if (error) return jsonError("Analytics temporarily unavailable.", 503);
  // Fail rather than return a possibly truncated default PostgREST result.
  if (!Array.isArray(data) || data.length >= 1000) {
    return jsonError("Analytics range is too large. Use a narrower window.", 422);
  }
  return Response.json({ metric: "sponsor_ctr_by_neighborhood", from: window.from, to: window.to, rows: data });
}

export function GET(request: Request) {
  return secureApi(request, { methods }, () => analytics(request));
}

export function OPTIONS(request: Request) {
  return secureApi(request, { methods }, async () => new Response(null, { status: 204 }));
}
