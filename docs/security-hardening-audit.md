# Security and production hardening audit

Base: Lab 6, `feature/sponsor-selection`, public commit `32a3f44` (PR #7).

## Architecture and scope

The assignment examples use an Express API, Vite client, and local PostgreSQL.
This repository instead uses Next.js App Router for both pages and API routes,
and Supabase for PostgreSQL, authentication and row-level access rules. This
implementation retains that architecture. The local production Compose stack
builds a standalone, non-root Next.js server, an unprivileged NGINX reverse proxy,
and a private Redis instance for shared rate limiting. It does not replace
the managed Supabase database or introduce an unused Express application.
The supplied property-docker-starter ZIP is a separate classroom demo with
fictional rental rows, no listing editing/authentication, and no sponsor
matching. Its NGINX-to-API proxy and private database pattern are useful
references; its demo application and sample credentials are not imported.

## Controls implemented

| Assignment part | Implementation in this project |
| --- | --- |
| Secrets | Existing `.gitignore` ignores real environment files and allows only `.env.example` with placeholders. `.dockerignore` excludes credentials from build context. The actual original Git history must still be audited on the developer's checkout. |
| HTTP headers and strict CORS | `next.config.ts` disables X-Powered-By and sets nosniff, SAMEORIGIN, referrer, permissions and limited CSP headers. API handlers require the configured exact frontend origin when an Origin header is supplied; OPTIONS permits only supported methods and headers. No wildcard origin. |
| Input validation | GET /api/listings and the read-only /api/properties alias validate minPrice, maxPrice and Apartment/Condo/House/all before querying approved rows. The Supabase client uses structured filters; results are limited to 50. POST/PATCH retain authentication, owner/draft restrictions and strict schemas, cap JSON to 10 KB, and reject invalid Bearer format. |
| Rate limiting | 100 requests/15 minutes and 5 create/edit actions/hour. Redis uses atomic increments with expirations. IPs from trusted infrastructure headers are HMAC-hashed before keys are stored; missing trusted IPs share a conservative bucket. Local memory mode is for development/single-process tests only. |
| Production containers | Root Dockerfile builds Next standalone, runs as node. NGINX runs as nginx on 8080. Redis is attached to a private network with no host port. Supabase is hosted externally and is not a local exposed database container. Local API port 5000 and frontend port 80 bind to loopback. |
| Admin sync | No /api/admin/trigger-sync existed in Lab 6; the assignment makes it conditional. The existing protected POST/PATCH routes receive the strict action limit instead. |

The CSP prevents unwanted framing and plugins, not every possible script
injection. CORS is not authentication. The rate limiter covers application API
routes, not direct Supabase public API requests or all SSR page loads; those
require separate Supabase policies, provider protections and appropriate edge
limits. The public database key remains intentionally limited by RLS;
the Supabase secret key is server-only.

## Local and deployment configuration

Use ignored `.env.local` for development, `.env.production.local` for the
local Compose exercise, and Vercel's private environment settings for a deployed
branch. Retain your real Supabase development credentials privately; do not
commit, print, or take screenshots of them. Generate a new random 32-byte
hexadecimal rate-limit secret locally. Docker sets redis mode automatically
and connects to the private Redis container. Supabase's database password and
secret keys are managed in Supabase; rotate compromised credentials there
before considering any Git history rewrite.

Production Vercel requires an authenticated, TLS-enabled shared Redis URL,
a random RATE_LIMIT_SECRET, RATE_LIMIT_BACKEND=redis and FRONTEND_URL equal to
the actual HTTPS frontend origin. Configure these before promoting a deployment.
The code fails closed with 503 if its production limiter is unavailable rather
than silently dropping the security control. Docker's loopback-exposed API is
for local testing only; when publicly self-hosting, expose only a TLS-enabled
reverse proxy and remove the direct host API port. Never trust its proxy
headers through a directly public API port.

## What has and has not been verified

- Source snapshot: only .env.example was present; the assignment's example
  weak database password was not found in tracked snapshot files. This is
  not a complete original Git history audit.
- The original package audit reported five vulnerable packages (including a
  critical Next.js advisory). Updated Next.js from 16.3.4 to 16.5.3, matching
  ESLint config, Zod and affected lockfile dependencies using npm audit fix,
  without --force. The resulting audit reported zero known vulnerabilities
  at the time of testing; this is not a guarantee of complete security.
- Final regression checks: 40/40 automated tests, ESLint and production Next.js
  build passed. Automated tests cover query validation, JSON limits, CORS, authentication
  format, public/action limiter thresholds and failure handling, in addition
  to the earlier project tests.
- Final Next.js 16.5.3 standalone HTTP checks used the explicitly selected memory backend
  and no real Supabase credentials. Forbidden origin returned 403 with
  security headers and no permissive CORS header; invalid price returned 400;
  the final five of 105 local invalid-filter requests returned 429. A valid
  query returned 503 because database credentials were intentionally absent.
- Docker/Redis runtime and actual Supabase connectivity still require the
  developer's local production verification. Do not claim a container test,
  production credential change or live deployment until it has been performed.
- Execute the original Git history audit, then run the production stack
  and `scripts/verify-security.ps1`. Save four screenshots of genuine output
  for the assignment. Keep all credentials out of screenshots.

## References

- Next.js security headers: https://nextjs.org/docs/app/api-reference/config/next-config-js/headers
- Next.js self-hosting/reverse proxy: https://nextjs.org/docs/app/guides/self-hosting
- Vercel request headers: https://vercel.com/docs/headers/request-headers
- GitHub secret remediation: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

## Final local verification (December 17-18, 2026)

- Git audit found no matching tracked environment files or history containing the specified insecure password.
- Generated a private rate-limiting secret.
- Package installation reported zero known vulnerabilities.
- All 40 automated tests passed.
- ESLint and production build passed.
- All three Docker containers started successfully.
- Valid API request returned HTTP 200.
- Backend and frontend ran as node and nginx, respectively.
- Unauthorized origin returned HTTP 403 with the required security headers.
- Negative minPrice returned HTTP 400 with the expected error message.
- The final five of 105 API requests returned HTTP 429.
- The website loaded locally with existing property listings.

These results supersede the preliminary verification limitations above. The original Next.js and Supabase architecture was retained instead of replacing it with the Express classroom example. Public production deployment was not tested.

