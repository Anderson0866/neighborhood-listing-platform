import { loadSponsorForClick } from "@/lib/load-sponsor-candidates";
import { PROPERTY_SPONSOR_PLACEMENT } from "@/lib/select-sponsor";
import { approvedSponsorDestination } from "@/lib/sponsor-destination";
import { secureApi } from "@/lib/api-security";

const uuidPattern =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const headers = { "Cache-Control": "no-store" };

async function redirectSponsor(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!uuidPattern.test(id)) {
    return new Response("Sponsor link unavailable", { status: 404, headers });
  }

  try {
    const sponsor = await loadSponsorForClick(id, PROPERTY_SPONSOR_PLACEMENT, new Date());
    const destination = approvedSponsorDestination(sponsor);
    if (!destination) {
      return new Response("Sponsor link unavailable", { status: 404, headers });
    }

    return new Response(null, {
      status: 307,
      headers: { ...headers, Location: destination.href, "Referrer-Policy": "no-referrer" },
    });
  } catch {
    return new Response("Sponsor link temporarily unavailable", { status: 503, headers });
  }
}

const methods = ["GET", "HEAD"] as const;

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return secureApi(request, { methods }, () => redirectSponsor(params));
}

export function OPTIONS(request: Request) {
  return secureApi(request, { methods }, async () => new Response(null, { status: 204 }));
}
