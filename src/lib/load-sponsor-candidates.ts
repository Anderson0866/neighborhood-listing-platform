import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { eligibleServiceZipCodes } from "./sponsor-distance";

function sponsorDb() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Sponsor database configuration is missing.");
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function activeCampaigns(placement: string, now: Date) {
  const timestamp = now.toISOString();

  return sponsorDb()
    .from("sponsors")
    .select(
      "id, name, message, website, approved, active_status, placements, starts_at, ends_at, priority, service_zip_codes",
    )
    .eq("approved", true)
    .eq("active_status", true)
    .contains("placements", [placement])
    .lte("starts_at", timestamp)
    .gt("ends_at", timestamp);
}

export async function loadSponsorCandidates(
  placement: string,
  now: Date,
  zipCode: string,
) {
  const serviceZips = eligibleServiceZipCodes(zipCode);
  if (serviceZips.length === 0) return [];

  const { data, error } = await activeCampaigns(placement, now)
    .overlaps("service_zip_codes", serviceZips)
    .order("priority", { ascending: false })
    .order("id")
    .limit(1000);

  if (error) throw error;
  return data ?? [];
}

export async function loadSponsorForClick(id: string, placement: string, now: Date) {
  const { data, error } = await activeCampaigns(placement, now)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function recordSponsorImpression(
  sponsorId: string,
  placement: string,
  now: Date,
  zipCode: string | null,
  isClickable: boolean,
) {
  const id = randomUUID();
  const { error } = await sponsorDb().from("sponsor_impressions").insert({
    id,
    sponsor_id: sponsorId,
    placement,
    occurred_at: now.toISOString(),
    page_context: placement,
    property_zip_code: zipCode,
    is_clickable: isClickable,
  }).abortSignal(AbortSignal.timeout(2500));

  if (error) throw error;
  return id;
}

export async function recordSponsorClick(impressionId: string, sponsorId: string) {
  const { error } = await sponsorDb().rpc("record_sponsor_click", {
    p_impression_id: impressionId,
    p_sponsor_id: sponsorId,
  }).abortSignal(AbortSignal.timeout(2500));
  if (error) throw error;
}
