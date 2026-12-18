import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { secureApi, jsonError } from "@/lib/api-security";
import { parseListingFilters, readLimitedJson, bearerToken, MAX_LISTINGS, MAX_PRICE } from "@/lib/listing-security";

export const dynamic = "force-dynamic";

async function getListings(request: Request) {
  const parsed = parseListingFilters(new URL(request.url).searchParams);
  if (!parsed.ok) return jsonError(parsed.error, 400);
  const { minPrice, maxPrice, propertyType } = parsed.filters;
  // Optional local read-only gateway for the outage drill; writes and detail routes still use Supabase.
  const url = process.env.LISTINGS_READ_GATEWAY_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { error: "Listings are temporarily unavailable." },
      { status: 503 }
    );
  }

  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  let query = supabase
    .from("properties")
    .select(
      "id, title, property_type, description, street_address, city, state, zip_code, price, bedrooms, bathrooms, square_feet, amenities, image_path, image_alt_text"
    )
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(MAX_LISTINGS);

  if (minPrice !== undefined) query = query.gte("price", minPrice);
  if (maxPrice !== undefined) query = query.lte("price", maxPrice);
  if (propertyType !== undefined) query = query.eq("property_type", propertyType);
  // Supabase builds a structured query; no user input is interpolated into SQL.
  const { data, error } = await query.abortSignal(AbortSignal.timeout(5000));

  if (error) {
    console.error("Listings query failed.");
    return NextResponse.json(
      { error: "Listings are temporarily unavailable." },
      { status: 500 }
    );
  }

  return NextResponse.json({ listings: data });
}

const NewListing = z.strictObject({
  title: z.string().trim().min(3).max(160),
  property_type: z.enum(["Apartment", "Condo", "House"]),
  description: z.string().trim().min(10).max(3000),
  street_address: z.string().trim().min(3).max(180),
  city: z.string().trim().min(2).max(100),
  state: z.literal("CA"),
  zip_code: z.string().regex(/^[0-9]{5}$/),
  price: z.number().finite().nonnegative().max(MAX_PRICE),
  bedrooms: z.number().int().nonnegative(),
  bathrooms: z.number().nonnegative().multipleOf(0.5),
  square_feet: z.number().int().positive(),
  amenities: z.array(z.enum([
    "parking", "laundry", "balcony",
    "air_conditioning", "pool", "gym",
  ])).max(6),
  image_path: z.enum([
    "/properties/apartment.jpg",
    "/properties/condo.jpg",
    "/properties/house.jpg",
  ]),
  image_alt_text: z.string().trim().min(10).max(250),
});

async function createListing(request: Request) {
  const token = bearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { error: "Listings are temporarily unavailable." },
      { status: 503 }
    );
  }

  const json = await readLimitedJson(request);
  if (!json.ok) return jsonError(json.error, json.status);
  const body = json.body;

  const parsed = NewListing.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the listing fields and try again." },
      { status: 400 }
    );
  }

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error: authError } =
    await supabase.auth.getUser(token);

  if (authError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const listing = parsed.data;
  const { data, error } = await supabase
    .from("properties")
    .insert({
      ...listing,
      address: `${listing.street_address}, ${listing.city}, ${listing.state} ${listing.zip_code}`,
      owner_id: user.id,
      status: "draft",
    })
    .select("id, status")
    .single();

  if (error) {
    console.error("Create listing failed.");
    return NextResponse.json(
      { error: "Listing could not be saved." },
      { status: 403 }
    );
  }

  return NextResponse.json({ listing: data }, { status: 201 });
}

const ListingChanges = z.strictObject({
  id: z.uuid(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(3000).optional(),
  price: z.number().finite().nonnegative().max(MAX_PRICE).optional(),
}).refine(
  (value) =>
    value.title !== undefined ||
    value.description !== undefined ||
    value.price !== undefined
);

async function patchListing(request: Request) {
  const token = bearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { error: "Listings are temporarily unavailable." },
      { status: 503 }
    );
  }

  const json = await readLimitedJson(request);
  if (!json.ok) return jsonError(json.error, json.status);
  const body = json.body;

  const parsed = ListingChanges.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the listing changes and try again." },
      { status: 400 }
    );
  }

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error: authError } =
    await supabase.auth.getUser(token);

  if (authError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { id, ...changes } = parsed.data;
  const { data, error } = await supabase
    .from("properties")
    .update(changes)
    .eq("id", id)
    .eq("owner_id", user.id)
    .in("status", ["draft", "rejected"])
    .select("id, status")
    .maybeSingle();

  if (error) {
    console.error("Edit listing failed.");
    return NextResponse.json(
      { error: "Listing could not be updated." },
      { status: 403 }
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Editable listing not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ listing: data });
}

const methods = ["GET", "HEAD", "POST", "PATCH"] as const;

export function GET(request: Request) {
  return secureApi(request, { methods }, () => getListings(request));
}

export function POST(request: Request) {
  return secureApi(request, { methods, strict: true }, () => createListing(request));
}

export function PATCH(request: Request) {
  return secureApi(request, { methods, strict: true }, () => patchListing(request));
}

export function OPTIONS(request: Request) {
  return secureApi(request, { methods }, async () => new Response(null, { status: 204 }));
}
