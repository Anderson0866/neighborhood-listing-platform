// Deterministic local upstream. No external RESO account, credentials, or database changes.
import { createServer } from "node:http";
createServer((req, res) => {
  const success = req.url === "/healthy";
  res.writeHead(success ? 200 : 500, { "content-type": "application/json" });
  res.end(JSON.stringify(success ? { value: [] } : { error: "Simulated upstream HTTP 500" }));
}).listen(8080, "0.0.0.0", () => console.log("RESO mock ready: /failure returns HTTP 500; /healthy returns 200."));
