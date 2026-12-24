type SponsorContext = {
  zipCode: string | null;
  placement: string;
  now: Date;
};

type SponsorCandidate = {
  id: string;
  approved: boolean;
  active_status: boolean;
  placements: readonly string[];
  starts_at: string | null;
  ends_at: string | null;
  priority: number;
  service_zip_codes: readonly string[];
  distanceMiles?: number | null;
};

export const PROPERTY_SPONSOR_PLACEMENT = "property-detail";
export const NEARBY_RADIUS_MILES = 10;

export function selectSponsor<T extends SponsorCandidate>(
  context: SponsorContext,
  candidates: readonly T[],
): T | undefined {
  const { zipCode, placement, now } = context;
  if (!zipCode || !/^[0-9]{5}$/.test(zipCode)) return undefined;

  const time = now.getTime();
  const eligible = candidates.filter((sponsor) => {
    if (!sponsor.approved || !sponsor.active_status) return false;
    if (!sponsor.placements.includes(placement)) return false;
    if (!sponsor.starts_at || !sponsor.ends_at) return false;

    const start = Date.parse(sponsor.starts_at);
    const end = Date.parse(sponsor.ends_at);
    if (!(time >= start && time < end)) return false;

    const distance = sponsor.distanceMiles;
    return (
      sponsor.service_zip_codes.includes(zipCode) ||
      (typeof distance === "number" &&
        distance >= 0 &&
        distance <= NEARBY_RADIUS_MILES)
    );
  });

  return eligible.sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  })[0];
}