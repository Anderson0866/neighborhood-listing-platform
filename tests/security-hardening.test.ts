import assert from "node:assert/strict";
import test from "node:test";
import { parseListingFilters, readLimitedJson, bearerToken, MAX_LISTINGS } from "../src/lib/listing-security";
import { allowedOrigin, corsPreflightAllowed, secureApi } from "../src/lib/api-security";
import { createMemoryLimiter, PUBLIC_LIMIT, ACTION_LIMIT } from "../src/lib/rate-limit";

test("valid filters accept actual database property types, bounds, and all", () => {
  assert.deepEqual(parseListingFilters(new URLSearchParams("minPrice=0&maxPrice=650000&propertyType=condo")), {
    ok: true, filters: { minPrice: 0, maxPrice: 650000, propertyType: "Condo" },
  });
  assert.deepEqual(parseListingFilters(new URLSearchParams("propertyType=all")), { ok: true, filters: {} });
  assert.equal(MAX_LISTINGS, 50);
});

test("negative, fractional, oversized, injection-like, unknown, and duplicate filters are rejected", () => {
  for (const raw of [
    "minPrice=-500", "minPrice=5.5", "minPrice=100000001", "minPrice=1e4",
    "minPrice=12%20OR%201%3D1", "minPrice=0&maxPrice=-1",
    "propertyType=spaceship", "minPrice=1&minPrice=2", "other=1",
    "minPrice=10&maxPrice=9", "propertyType=House&propertyType=Condo",
  ]) {
    assert.equal(parseListingFilters(new URLSearchParams(raw)).ok, false, raw);
  }
  assert.deepEqual(parseListingFilters(new URLSearchParams("minPrice=-500")), {
    ok: false, error: "Invalid minPrice parameter.",
  });
});

test("CORS accepts exact configured origin and no-origin tools, not lookalikes or null", () => {
  assert.equal(allowedOrigin(null, "https://example.test"), true);
  assert.equal(allowedOrigin("https://example.test", "https://example.test"), true);
  assert.equal(allowedOrigin("https://example.test.evil.test", "https://example.test"), false);
  assert.equal(allowedOrigin("null", "https://example.test"), false);
  assert.equal(allowedOrigin("https://example.test", undefined), false);
  assert.equal(allowedOrigin("https://example.test", "https://example.test/path"), false);
});

test("CORS preflight rejects unexpected methods and headers", () => {
  const make = (method: string, headers: string) => new Request("http://localhost/api/listings", {
    method: "OPTIONS", headers: {
      "Access-Control-Request-Method": method, "Access-Control-Request-Headers": headers,
    },
  });
  assert.equal(corsPreflightAllowed(make("PATCH", "Content-Type, Authorization"), ["GET", "PATCH"]), true);
  assert.equal(corsPreflightAllowed(make("DELETE", "content-type"), ["GET", "PATCH"]), false);
  assert.equal(corsPreflightAllowed(make("GET", "X-Anything"), ["GET", "PATCH"]), false);
});

test("JSON body enforces content type, strict JSON and 10 KB cap without Content-Length", async () => {
  const req = (body: string, type = "application/json", extra: HeadersInit = {}) => new Request("http://localhost/api/listings", {
    method: "POST", body, headers: { "Content-Type": type, ...extra },
  });
  assert.deepEqual(await readLimitedJson(req('{"title":"House"}')), { ok: true, body: { title: "House" } });
  assert.deepEqual(await readLimitedJson(req("oops")), { ok: false, status: 400, error: "Invalid JSON." });
  assert.equal((await readLimitedJson(req("{}", "text/plain"))).ok, false);
  const big = await readLimitedJson(req(JSON.stringify({ title: "x".repeat(10240) })));
  assert.deepEqual(big, { ok: false, status: 413, error: "JSON body exceeds 10 KB." });
  assert.deepEqual(await readLimitedJson(req("{}", "application/json", { "Content-Length": "11000" })), big);
});

test("authorization accepts one Bearer token, not other schemes", () => {
  const req = (authorization: string) => new Request("https://example.test", { headers: { authorization } });
  assert.equal(bearerToken(req("Bearer demo-token")), "demo-token");
  assert.equal(bearerToken(req("Basic demo-token")), undefined);
  assert.equal(bearerToken(req("Bearer a b")), undefined);
});

test("public limit permits 100, blocks 101, and resets after its window", () => {
  const consume = createMemoryLimiter();
  for (let i = 1; i <= 100; i++) assert.equal(consume("public:test", PUBLIC_LIMIT, 0).allowed, true);
  const blocked = consume("public:test", PUBLIC_LIMIT, 0);
  assert.deepEqual(blocked, { allowed: false, remaining: 0, resetSeconds: 900 });
  assert.equal(consume("public:test", PUBLIC_LIMIT, PUBLIC_LIMIT.windowMs).allowed, true);
});

test("strict actions allow 5, block the sixth, and remain separate from public requests", () => {
  const consume = createMemoryLimiter();
  for (let i = 1; i <= 5; i++) assert.equal(consume("action:test", ACTION_LIMIT, 0).allowed, true);
  assert.equal(consume("action:test", ACTION_LIMIT, 0).allowed, false);
  assert.equal(consume("public:test", PUBLIC_LIMIT, 0).allowed, true);
  assert.equal(consume("action:test", ACTION_LIMIT, ACTION_LIMIT.windowMs).allowed, true);
});

test("capacity limit cannot bypass a counter by evicting live entries", () => {
  const consume = createMemoryLimiter(1);
  consume("public:test", PUBLIC_LIMIT, 0);
  assert.throws(() => consume("public:other", PUBLIC_LIMIT, 0));
  assert.equal(consume("public:other", PUBLIC_LIMIT, PUBLIC_LIMIT.windowMs).allowed, true);
});

test("API guard rejects wrong origins and returns no permissive CORS header", async () => {
  let ran = false;
  const response = await secureApi(new Request("https://local.test/api/listings", {
    headers: { origin: "https://evil-hacker-site.com" },
  }), { methods: ["GET"], consume: async () => { throw new Error("must not run"); } }, async () => {
    ran = true; return Response.json({ ok: true });
  });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  assert.equal(ran, false);
});

test("API guard emits 429 and Retry-After before running a limited handler", async () => {
  const response = await secureApi(new Request("http://localhost/api/listings"), {
    methods: ["GET"],
    consume: async () => ({ allowed: false, remaining: 0, resetSeconds: 60 }),
  }, async () => { throw new Error("must not reach handler"); });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "60");
});

test("API guard fails closed when the configured limiter is unavailable", async () => {
  const response = await secureApi(new Request("http://localhost/api/listings"), {
    methods: ["GET"], consume: async () => { throw new Error("network error"); },
  }, async () => { throw new Error("must not reach handler"); });
  assert.equal(response.status, 503);
});

test("API guard applies both counters to writes and stops before sensitive operation", async () => {
  const scopes: string[] = [];
  const response = await secureApi(new Request("http://localhost/api/listings", { method: "POST" }), {
    methods: ["POST", "PATCH"], strict: true,
    consume: async (_request, scope) => {
      scopes.push(scope);
      return { allowed: scope === "public", remaining: 0, resetSeconds: 60 };
    },
  }, async () => { throw new Error("must not reach handler"); });
  assert.deepEqual(scopes, ["public", "action"]);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("RateLimit-Limit"), "5");
});
