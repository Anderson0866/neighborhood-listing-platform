import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "redis";

export type Limit = { max: number; windowMs: number };
export type Decision = { allowed: boolean; remaining: number; resetSeconds: number };

export const PUBLIC_LIMIT: Limit = { max: 100, windowMs: 15 * 60_000 };
export const ACTION_LIMIT: Limit = { max: 5, windowMs: 60 * 60_000 };
type Counter = { count: number; expires: number };

export function createMemoryLimiter(capacity = 10_000) {
  const counters = new Map<string, Counter>();
  return (key: string, limit: Limit, now = Date.now()): Decision => {
    let entry = counters.get(key);
    if (!entry || entry.expires <= now) {
      if (counters.size >= capacity) {
        for (const [oldKey, counter] of counters) {
          if (counter.expires <= now) counters.delete(oldKey);
        }
        if (!counters.has(key) && counters.size >= capacity) {
          // Do not evict live counters and accidentally permit bypass.
          throw new Error("Rate limiter capacity exceeded.");
        }
      }
      entry = { count: 0, expires: now + limit.windowMs };
      counters.set(key, entry);
    }
    entry.count++;
    return {
      allowed: entry.count <= limit.max,
      remaining: Math.max(0, limit.max - entry.count),
      resetSeconds: Math.max(1, Math.ceil((entry.expires - now) / 1000)),
    };
  };
}

const memory = createMemoryLimiter();
const processSecret = randomBytes(32);
const newRedisClient = (url: string) => createClient({
  url,
  socket: { connectTimeout: 1500, reconnectStrategy: false },
  disableOfflineQueue: true,
});
type RedisClient = ReturnType<typeof newRedisClient>;
let redis: RedisClient | undefined;
let connection: Promise<RedisClient> | undefined;

// A fixed window is anchored at the first request. Increment and expiry are atomic.
const incrementScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return {count, ttl}
`;

async function redisClient(url: string): Promise<RedisClient> {
  if (redis?.isReady) return redis;
  if (connection) return connection;
  const client = newRedisClient(url);
  // Never log a connection URL or credential.
  client.on("error", () => {});
  redis = client;
  const connecting = client.connect().then(() => client).catch((error: unknown) => {
    redis = undefined;
    throw error;
  }).finally(() => { connection = undefined; });
  connection = connecting;
  return connecting;
}

function clientAddress(request: Request): string {
  // Use only infrastructure-managed values; never trust arbitrary X-Forwarded-For.
  const source = process.env.VERCEL === "1"
    ? request.headers.get("x-forwarded-for")
    : process.env.TRUST_NGINX_PROXY === "1"
      ? request.headers.get("x-verified-client-ip")
      : null;
  const address = source?.trim();
  // No trusted IP available: share one conservative bucket instead of trusting spoofable data.
  return address && isIP(address) ? address.toLowerCase() : "unidentified";
}

export async function consumeLimit(request: Request, scope: "public" | "action"): Promise<Decision> {
  const limit = scope === "public" ? PUBLIC_LIMIT : ACTION_LIMIT;
  const backend = process.env.RATE_LIMIT_BACKEND ??
    (process.env.NODE_ENV === "production" ? "redis" : "memory");
  if (backend !== "redis" && backend !== "memory") throw new Error("Invalid rate-limit backend.");
  const secret = process.env.RATE_LIMIT_SECRET;
  if (backend === "redis" && (!secret || !/^[a-fA-F0-9]{64}$/.test(secret))) {
    throw new Error("Rate-limit secret must be 32 random bytes in hexadecimal.");
  }
  const digest = createHmac("sha256", secret ?? processSecret).update(clientAddress(request)).digest("hex");
  const key = `neighborhood:rate:${scope}:${digest}`;
  if (backend === "memory") return memory(key, limit);

  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Redis is not configured.");
  if (process.env.VERCEL === "1" && !url.startsWith("rediss://")) {
    throw new Error("Use TLS for the external Redis connection.");
  }
  const client = await redisClient(url);
  const result = await client.withCommandOptions({
    abortSignal: AbortSignal.timeout(2000),
    rejectInFlight: true,
  }).eval(incrementScript, {
    keys: [key], arguments: [String(limit.windowMs)],
  });
  if (!Array.isArray(result) || result.length !== 2) throw new Error("Invalid Redis response.");
  const count = Number(result[0]);
  const ttl = Number(result[1]);
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(ttl) || ttl < 0) {
    throw new Error("Invalid Redis rate-limit counter.");
  }
  return {
    allowed: count <= limit.max,
    remaining: Math.max(0, limit.max - count),
    resetSeconds: Math.max(1, Math.ceil(ttl / 1000)),
  };
}
