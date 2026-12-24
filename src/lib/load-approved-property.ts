import "server-only";
import { createClient } from "@supabase/supabase-js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadApprovedProperty(id: string) {
  if (!uuidPattern.test(id)) return null;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Property database configuration is missing.");
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from("properties")
    .select("id, title, street_address, city, state, zip_code, price, bedrooms, bathrooms, square_feet, image_path, image_alt_text")
    .eq("id", id)
    .eq("status", "approved")
    .maybeSingle();

  if (error) {
    throw new Error(`Property lookup failed: ${error.message}`);
  }

  return data;
}
