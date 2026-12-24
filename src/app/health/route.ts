// Process liveness only. The CI readiness check separately verifies /api/properties.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ status: "healthy" }, { headers: { "Cache-Control": "no-store" } });
}
