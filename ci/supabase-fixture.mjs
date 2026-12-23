// Synthetic PostgREST subset for CI only. Never connect this service to real records.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const source = JSON.parse(readFileSync(new URL("../data/generated/listings-01.raw.json", import.meta.url), "utf8"));
const listings = source.properties.map((p, i) => ({
  ...p, id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  status: "approved", created_at: "2026-01-01T00:00:00Z",
}));
const sponsor = {
  id: "00000000-0000-4000-8000-000000000101",
  name: "Demo neighborhood sponsor", message: "Synthetic sponsor for automated testing.",
  website: "https://example.com/", approved: true, active_status: true,
  placements: ["property-detail"], starts_at: "2020-01-01T00:00:00Z",
  ends_at: "2100-01-01T00:00:00Z", priority: 1,
  service_zip_codes: [...new Set(listings.map(p => p.zip_code))],
};
function reply(res, code, data) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(data === undefined ? undefined : JSON.stringify(data));
}
createServer((req, res) => {
  const url = new URL(req.url, "http://fixture");
  if (req.method === "GET" && url.pathname === "/rest/v1/properties") {
    const rows = listings.filter(p => [...url.searchParams].every(([key, value]) => {
      if (value.startsWith("eq.")) return String(p[key]) === value.slice(3);
      if (value.startsWith("gte.")) return Number(p[key]) >= Number(value.slice(4));
      if (value.startsWith("lte.")) return Number(p[key]) <= Number(value.slice(4));
      return true;
    }));
    return reply(res, 200, rows.slice(0, Number(url.searchParams.get("limit") ?? rows.length)));
  }
  if (req.method === "GET" && url.pathname === "/rest/v1/sponsors") {
    return reply(res, 200, [sponsor]);
  }
  if (req.method === "POST" && url.pathname === "/rest/v1/sponsor_impressions") {
    // Acknowledge only the simulated impression; no persistence or real credentials.
    req.resume();
    return reply(res, 201);
  }
  return reply(res, 404, { message: "CI fixture does not implement this operation" });
}).listen(Number(process.env.FIXTURE_PORT ?? 54321), "0.0.0.0");
