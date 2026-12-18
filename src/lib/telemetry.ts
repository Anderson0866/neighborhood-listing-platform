const dayMs = 24 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function readClickImpression(request: Request): string | undefined {
  if (request.method !== "GET") return undefined;
  // Ignore explicit browser prefetch signals. This is not a guarantee that
  // a click came from a human; no fingerprint or PII is collected.
  if (["sec-purpose", "purpose"].some(name => /prefetch|preview/i.test(request.headers.get(name) ?? ""))) {
    return undefined;
  }
  const ids = new URL(request.url).searchParams.getAll("impression");
  return ids.length === 1 && uuid.test(ids[0]) ? ids[0] : undefined;
}

type WindowResult = { ok: true; from: string; to: string } | { ok: false; error: string };

function isoTimestamp(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) return NaN;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return NaN;
  const canonical = value.includes(".") ? value : value.replace("Z", ".000Z");
  return new Date(timestamp).toISOString() === canonical ? timestamp : NaN;
}

export function parseAnalyticsWindow(params: URLSearchParams, now = Date.now()): WindowResult {
  for (const key of params.keys()) {
    if (!["from", "to"].includes(key) || params.getAll(key).length !== 1) {
      return { ok: false, error: "Unsupported or repeated analytics parameter." };
    }
  }
  const from = params.has("from") ? isoTimestamp(params.get("from")!) : now - 7 * dayMs;
  const to = params.has("to") ? isoTimestamp(params.get("to")!) : now;
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to ||
      to - from > 30 * dayMs || from < now - 31 * dayMs || to > now + 60_000) {
    return { ok: false, error: "Supply a recent UTC reporting window of at most 30 days." };
  }
  return { ok: true, from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}
