// Local exercise only: forward read-only listings queries to one fixed Supabase origin.
import { createServer } from "node:http";
import { request as httpsRequest } from "node:https";

const upstream = new URL(process.env.UPSTREAM_SUPABASE_URL);
if (upstream.protocol !== "https:" || upstream.username || upstream.password ||
    upstream.pathname !== "/" || upstream.search || upstream.hash) {
  throw new Error("Expected a fixed HTTPS Supabase origin.");
}
const allowedHeaders = ["apikey", "authorization", "accept", "accept-profile", "prefer", "range", "range-unit", "x-client-info"];
const responseHeaders = ["content-type", "content-encoding", "content-range", "range-unit", "preference-applied"];
const server = createServer((req, res) => {
  const incoming = new URL(req.url || "/", "http://localhost");
  if (!["GET", "HEAD"].includes(req.method) || incoming.pathname !== "/rest/v1/properties") {
    res.writeHead(404).end();
    return;
  }
  // Do not accept an upstream hostname or authorization override from a query parameter.
  const target = new URL("/rest/v1/properties" + incoming.search, upstream);
  const headers = {};
  for (const name of allowedHeaders) {
    if (req.headers[name] !== undefined) headers[name] = req.headers[name];
  }
  const outbound = httpsRequest(target, { method: req.method, headers, timeout: 4500 }, (reply) => {
    const safeHeaders = {};
    for (const name of responseHeaders) {
      if (reply.headers[name] !== undefined) safeHeaders[name] = reply.headers[name];
    }
    res.writeHead(reply.statusCode ?? 502, safeHeaders);
    reply.pipe(res);
    reply.on("error", () => res.destroy());
  });
  outbound.on("timeout", () => outbound.destroy());
  outbound.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" }).end('{"message":"Database upstream unavailable"}');
    else res.destroy();
  });
  res.on("close", () => outbound.destroy());
  outbound.end();
});
server.listen(8080, "0.0.0.0", () => console.log("Read-only Supabase gateway ready."));
