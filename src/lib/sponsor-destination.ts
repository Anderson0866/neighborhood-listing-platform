type SponsorDestinationRecord = {
  approved: boolean;
  website: string | null;
};

export function approvedSponsorDestination(
  sponsor: SponsorDestinationRecord | null,
): URL | undefined {
  const website = sponsor?.website;
  if (!sponsor?.approved || !website || !/^https:\/\/[^/?#\\\s]+/i.test(website)) {
    return undefined;
  }

  if (/[\s\\]/.test(website)) return undefined;

  try {
    const destination = new URL(website);
    if (destination.protocol === "https:" && !destination.username && !destination.password) {
      return destination;
    }
  } catch {
    return undefined;
  }
}
