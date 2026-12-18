import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAnalyticsWindow, readClickImpression } from "../src/lib/telemetry";

const now = Date.parse("2026-12-18T20:00:00.000Z");
test("defaults analytics to seven recent days", () => {
  assert.deepEqual(parseAnalyticsWindow(new URLSearchParams(), now), {
    ok: true, from: "2026-12-11T20:00:00.000Z", to: "2026-12-18T20:00:00.000Z",
  });
});
test("rejects impossible dates, repeated parameters, reversed and oversized windows", () => {
  for (const query of [
    "from=2026-11-10T00:00:00Z",
    "from=2026-12-18T20:00:00Z",
    "from=2026-02-31T00:00:00Z",
    "from=2026-12-18&from=2026-12-17",
    "other=1",
    "to=2026-12-19T00:00:00Z",
  ]) assert.equal(parseAnalyticsWindow(new URLSearchParams(query), now).ok, false, query);
});
test("counts only one well-formed explicit GET impression token", () => {
  const id = "00000000-0000-4000-8000-000000000601";
  const url = "http://localhost/api/sponsors/demo/click?impression=" + id;
  assert.equal(readClickImpression(new Request(url)), id);
  assert.equal(readClickImpression(new Request(url, { method: "HEAD" })), undefined);
  assert.equal(readClickImpression(new Request(url, { headers: { "Sec-Purpose": "prefetch" } })), undefined);
  assert.equal(readClickImpression(new Request(url + "&impression=" + id)), undefined);
  assert.equal(readClickImpression(new Request(url.replace(id, "garbage"))), undefined);
});
