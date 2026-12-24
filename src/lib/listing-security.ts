export const MAX_LISTINGS = 50;
export const MAX_PRICE = 100_000_000;
const MAX_BODY_BYTES = 10 * 1024;
const allowedTypes = ["Apartment", "Condo", "House"] as const;
type PropertyType = typeof allowedTypes[number];

type ListingFilters = {
  minPrice?: number;
  maxPrice?: number;
  propertyType?: PropertyType;
};

type FilterResult =
  | { ok: true; filters: ListingFilters }
  | { ok: false; error: string };

// URLSearchParams retains duplicates, unlike Object.fromEntries.
export function parseListingFilters(params: URLSearchParams): FilterResult {
  const filters: ListingFilters = {};
  const allowed = ["minPrice", "maxPrice", "propertyType"];
  for (const name of params.keys()) {
    if (!allowed.includes(name)) return { ok: false, error: "Unknown filter parameter." };
    if (params.getAll(name).length > 1) {
      return { ok: false, error: `Duplicate ${name} parameter.` };
    }
  }
  for (const name of ["minPrice", "maxPrice"] as const) {
    const value = params.get(name);
    if (value === null || value === "") continue;
    const price = Number(value);
    if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(price) || price > MAX_PRICE) {
      return { ok: false, error: `Invalid ${name} parameter.` };
    }
    filters[name] = price;
  }
  if (filters.minPrice !== undefined && filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice) {
    return { ok: false, error: "minPrice must not exceed maxPrice." };
  }
  const type = params.get("propertyType");
  if (type && type.toLowerCase() !== "all") {
    const match = allowedTypes.find((candidate) => candidate.toLowerCase() === type.toLowerCase());
    if (!match) return { ok: false, error: "Invalid propertyType parameter." };
    filters.propertyType = match;
  }
  return { ok: true, filters };
}

type BodyResult = { ok: true; body: unknown } |
  { ok: false; status: 400 | 413 | 415; error: string };

// Enforce the byte cap even when Content-Length is absent (chunked bodies).
export async function readLimitedJson(request: Request): Promise<BodyResult> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return { ok: false, status: 415, error: "Content-Type must be application/json." };
  }
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)))) {
    return { ok: false, status: 400, error: "Invalid Content-Length." };
  }
  const tooLarge = { ok: false, status: 413, error: "JSON body exceeds 10 KB." } as const;
  if (length !== null && Number(length) > MAX_BODY_BYTES) return tooLarge;
  if (!request.body) return { ok: false, status: 400, error: "Invalid JSON." };

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON." };
  } finally {
    reader.releaseLock();
  }
}

export function bearerToken(request: Request): string | undefined {
  // Refuse non-Bearer schemes and whitespace or multiple tokens.
  return request.headers.get("authorization")?.match(/^Bearer ([^\s,]+)$/i)?.[1];
}
