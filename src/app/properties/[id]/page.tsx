import ResilientImage from "../../../components/ResilientImage";
import FavoriteToggle from "../../../components/FavoriteToggle";
import Link from "next/link";
import { notFound } from "next/navigation";
import { properties } from "../../../data/properties";
import { loadApprovedProperty } from "../../../lib/load-approved-property";
import {
  loadSponsorCandidates,
  recordSponsorImpression,
} from "../../../lib/load-sponsor-candidates";
import {
  PROPERTY_SPONSOR_PLACEMENT,
  selectSponsor,
} from "../../../lib/select-sponsor";
import { approvedSponsorDestination } from "../../../lib/sponsor-destination";
import { nearestServiceDistanceMiles } from "../../../lib/sponsor-distance";

export const dynamic = "force-dynamic";

const placement = PROPERTY_SPONSOR_PLACEMENT;

export default async function PropertyDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const local = properties.find((property) => property.id === id);
  const listing = local ? null : await loadApprovedProperty(id);

  if (!local && !listing) notFound();

  const zipCode =
    listing?.zip_code ?? local?.address.match(/\b[0-9]{5}$/)?.[0] ?? null;
  const address =
    local?.address ??
    [listing?.street_address, listing?.city, listing?.state, zipCode]
      .filter(Boolean)
      .join(", ");
  const imagePath = local?.imagePath ?? listing?.image_path;
  const price = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Number(local?.price ?? listing?.price));

  const now = new Date();
  const candidates = zipCode
    ? await loadSponsorCandidates(placement, now, zipCode).catch(() => {
        console.error("Sponsor candidate lookup failed.");
        return [];
      })
    : [];
  const sponsor = selectSponsor(
    { zipCode, placement, now },
    candidates.map((candidate) => ({
      ...candidate,
      distanceMiles: nearestServiceDistanceMiles(
        zipCode,
        candidate.service_zip_codes,
      ),
    })),
  );
  const hasDestination = sponsor && approvedSponsorDestination(sponsor);

  let impressionId: string | undefined;
  if (sponsor) {
    try {
      // Save before exposing the click link so an immediate click cannot race
      // a deferred insert. A telemetry outage must never break the listing page.
      impressionId = await recordSponsorImpression(
        sponsor.id, placement, new Date(), zipCode, Boolean(hasDestination && zipCode),
      );
    } catch {
      console.error("Sponsor impression could not be recorded.");
    }
  }
  const impressionQuery = impressionId && zipCode
    ? `?impression=${encodeURIComponent(impressionId)}` : "";

  return (
    <main className="min-h-screen bg-white px-6 py-12 text-slate-900">
      <article className="mx-auto max-w-4xl">
        <Link href="/" className="text-blue-700 underline">
          Back to property listings
        </Link>

        <h1 className="mt-8 text-3xl font-bold">
          {local?.title ?? listing?.title ?? "Property listing"}
        </h1>
        {address && <p className="mt-2 text-slate-600">{address}</p>}

        {imagePath && (
          <div className="relative mt-8 aspect-video overflow-hidden rounded-xl">
            <ResilientImage src={imagePath} alt={local?.imageAltText ?? listing?.image_alt_text ?? "Property photo"} />
          </div>
        )}

        <p className="mt-6 text-2xl font-semibold text-blue-700">{price}</p>
        <p className="mt-2">
          {local?.bedrooms ?? listing?.bedrooms} bedrooms ·{" "}
          {local?.bathrooms ?? listing?.bathrooms} bathrooms
          {(local?.squareFeet ?? listing?.square_feet) != null && ` · ${(local?.squareFeet ?? listing?.square_feet)?.toLocaleString("en-US")} sq ft`}
        </p>

        <FavoriteToggle id={id} title={local?.title ?? listing?.title ?? "Property listing"} />

        <aside aria-label={sponsor ? "Sponsored content" : "Neighborhood resources"} className="mt-8 rounded-xl border border-blue-200 bg-blue-50 p-6">
          {sponsor ? (
            <>
              <p className="text-sm font-bold text-blue-700">Sponsored</p>
              <h2 className="mt-2 text-xl font-semibold">{sponsor.name}</h2>
              {sponsor.message && <p className="mt-2">{sponsor.message}</p>}
              {hasDestination && (
                <a
                  href={`/api/sponsors/${encodeURIComponent(sponsor.id)}/click${impressionQuery}`}
                  target="_blank" rel="noopener noreferrer"
                  className="mt-4 inline-block text-blue-700 underline"
                >
                  Visit {sponsor.name} (opens in a new tab)
                </a>
              )}
            </>
          ) : (
            <>
              <h2 className="text-xl font-semibold">Neighborhood resources</h2>
              <p className="mt-2">Explore more listings to learn about the area.</p>
            </>
          )}
        </aside>
      </article>
    </main>
  );
}