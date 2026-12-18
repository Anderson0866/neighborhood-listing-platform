import { consumeLimit, PUBLIC_LIMIT, ACTION_LIMIT, type Decision } from "./rate-limit";

export function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export function allowedOrigin(value: string | null, configured?: string): boolean {
  if (value === null) return true; // curl/server-to-server, not a substitute for authentication.
  if (!configured) return false;
  try {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) return false;
    return value === url.origin;
  } catch { return false; }
}

const allowedRequestHeaders = ["content-type", "authorization"];

export function corsPreflightAllowed(request: Request, methods: readonly string[]): boolean {
  const requestedMethod = request.headers.get("access-control-request-method");
  const requestedHeaders = request.headers.get("access-control-request-headers")
    ?.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean) ?? [];
  return (!requestedMethod || methods.includes(requestedMethod)) &&
    requestedHeaders.every((value) => allowedRequestHeaders.includes(value));
}

function addHeaders(response: Response, request: Request, originAllowed: boolean,
  methods: readonly string[], decision?: Decision, max?: number): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  const existingVary = headers.get("Vary");
  headers.set("Vary", existingVary ? existingVary + ", Origin" : "Origin");
  const origin = request.headers.get("origin");
  if (originAllowed && origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", [...methods, "OPTIONS"].join(", "));
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (decision && max) {
    headers.set("RateLimit-Limit", String(max));
    headers.set("RateLimit-Remaining", String(decision.remaining));
    headers.set("RateLimit-Reset", String(decision.resetSeconds));
    if (response.status === 429) headers.set("Retry-After", String(decision.resetSeconds));
  }
  return new Response(response.body, {
    status: response.status, statusText: response.statusText, headers,
  });
}

type SecurityOptions = {
  methods: readonly string[];
  strict?: boolean;
  // Injection lets tests exercise the complete guard without a live Redis instance.
  consume?: typeof consumeLimit;
};

export async function secureApi(
  request: Request,
  options: SecurityOptions,
  handler: () => Promise<Response>,
): Promise<Response> {
  const { methods, strict = false, consume = consumeLimit } = options;
  const configured = process.env.FRONTEND_URL ??
    (process.env.NODE_ENV !== "production" ? "http://localhost:3000" : undefined);
  const permitted = allowedOrigin(request.headers.get("origin"), configured);
  const finish = (response: Response, decision?: Decision, max?: number) =>
    addHeaders(response, request, permitted, methods, decision, max);
  if (!permitted) return finish(jsonError("Origin is not allowed.", 403));

  if (request.method === "OPTIONS" && !corsPreflightAllowed(request, methods)) {
    return finish(jsonError("CORS preflight is not allowed.", 403));
  }
  if (request.method !== "OPTIONS" && !methods.includes(request.method)) {
    return finish(jsonError("Method not allowed.", 405));
  }
  let decision: Decision;
  let max = PUBLIC_LIMIT.max;
  try {
    decision = await consume(request, "public");
    if (!decision.allowed) return finish(jsonError("Too many requests. Try again later.", 429), decision, max);
    if (strict && request.method !== "OPTIONS") {
      decision = await consume(request, "action");
      max = ACTION_LIMIT.max;
      if (!decision.allowed) return finish(jsonError("Action rate limit exceeded. Try again later.", 429), decision, max);
    }
  } catch {
    // Do not silently disable protection if Redis or configuration fails.
    return finish(jsonError("Request protection is temporarily unavailable.", 503));
  }

  try {
    return finish(request.method === "OPTIONS" ? new Response(null, { status: 204 }) : await handler(), decision, max);
  } catch {
    return finish(jsonError("Request could not be completed.", 500), decision, max);
  }
}
