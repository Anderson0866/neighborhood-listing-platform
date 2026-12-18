"use client";

import { useEffect, useState } from "react";
import FavoriteToggle from "./FavoriteToggle";
import ResilientImage from "./ResilientImage";

type Listing = {
  id: string;
  title: string | null;
  address?: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code?: string | null;
  price: number;
  bedrooms?: number | null;
  bathrooms?: number | null;
  square_feet?: number | null;
  image_path?: string | null;
  image_alt_text?: string | null;
};

type Filters = { propertyType?: string; minPrice?: number; maxPrice?: number };

export default function LiveListings({ propertyType, minPrice, maxPrice }: Filters) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [result, setResult] = useState<"ready" | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const params = new URLSearchParams();
  if (propertyType) params.set("propertyType", propertyType);
  if (minPrice !== undefined) params.set("minPrice", String(minPrice));
  if (maxPrice !== undefined) params.set("maxPrice", String(maxPrice));
  const query = params.toString();
  const invalidRange = minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice;

  useEffect(() => {
    if (invalidRange) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 8000);
    async function load() {
      try {
        const response = await fetch("/api/properties" + (query ? "?" + query : ""), {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Request failed");
        const body: { listings?: Listing[] } = await response.json();
        if (!Array.isArray(body.listings)) throw new Error("Invalid response");
        if (active) { setListings(body.listings); setResult("ready"); }
      } catch {
        if (active) { setListings([]); setResult("error"); }
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [query, attempt, invalidRange]);

  function retry() {
    setResult(null);
    setAttempt((value) => value + 1);
  }

  return (
    <section className="mt-14" aria-labelledby="live-listings-heading">
      <h2 id="live-listings-heading" className="text-2xl font-semibold">
        Database listings
      </h2>
      {invalidRange && <p role="alert">Minimum price must not exceed maximum price. Adjust your filters.</p>}
      {!invalidRange && result === null && <p role="status">Loading listings...</p>}
      {result === "error" && (
        <div className="my-6 rounded-lg border border-red-300 bg-red-50 p-4 text-red-900">
          <div role="alert">
            <h3 className="font-bold">Service Temporarily Unavailable</h3>
            <p className="mt-1">Unable to load property listings right now. Our database may be temporarily offline.</p>
          </div>
          <button type="button" onClick={retry}
            className="mt-3 rounded-md bg-red-800 px-4 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2">
            Retry Connection
          </button>
        </div>
      )}
      {result === "ready" && (
        <p role="status" className="mt-3">
          {listings.length ? `${listings.length} database listings available.` : "No approved listings match your search."}
        </p>
      )}
      {result === "ready" && listings.length > 0 && (
        <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => {
            const title = listing.title ?? "Property listing";
            const address = listing.street_address && listing.city
              ? [listing.street_address, listing.city, listing.state, listing.zip_code].filter(Boolean).join(", ")
              : listing.address ?? "Address details coming soon";
            return (
              <li key={listing.id}>
                <article className="h-full overflow-hidden rounded-xl border bg-white shadow-sm">
                  <div className="relative aspect-video">
                    <ResilientImage src={listing.image_path} alt={listing.image_alt_text ?? "Property photo"} />
                  </div>
                  <div className="p-5">
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p>{address}</p>
                    <p className="font-semibold">{Number(listing.price).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}</p>
                    <ul className="flex flex-wrap gap-3 text-sm">
                      {listing.bedrooms != null && <li>{listing.bedrooms} bedrooms</li>}
                      {listing.bathrooms != null && <li>{listing.bathrooms} bathrooms</li>}
                      {listing.square_feet != null && <li>{listing.square_feet.toLocaleString("en-US")} sq ft</li>}
                    </ul>
                    <a href={`/properties/${encodeURIComponent(listing.id)}`}
                      className="mt-4 inline-block text-blue-700 underline focus-visible:outline-2 focus-visible:outline-offset-2">
                      View details for {title}
                    </a>
                    <FavoriteToggle id={listing.id} title={title} />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
