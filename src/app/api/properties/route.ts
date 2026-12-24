// Read-only compatibility route for the assignment's /api/properties tests.
// Uses the exact same validation and shared public request counter as /api/listings.
import { GET as listingGET } from "../listings/route";
import { secureApi } from "@/lib/api-security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const response = await listingGET(request);
  if (response.headers.has("Access-Control-Allow-Origin")) {
    response.headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  }
  return response;
}

export function OPTIONS(request: Request) {
  return secureApi(request, { methods: ["GET", "HEAD"] }, async () => new Response(null, { status: 204 }));
}
