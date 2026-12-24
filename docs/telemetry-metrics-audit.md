# Telemetry Pipeline & Decision-Support Metrics Audit
## Neighborhood Listing Platform

### Scope and data sources

The current Next.js/Supabase prototype has `properties` (including `id`,
`zip_code`, `owner_id` and approval status), `sponsors`, `profiles`,
`property_sponsors`, `inquiries` and Lab 6's `sponsor_impressions`. The
original impression table records a server-rendered placement, not
viewport visibility. The telemetry migration adds `property_zip_code`,
`is_clickable` and `clicked_at` to support actual CTR.
The existing `/api/sponsors/[id]/click` route still validates campaign
eligibility and destination; it now marks a matched impression's first
click. A new authenticated `/api/analytics` route calls an aggregate RPC.

Voice calls, telephony webhooks, and inquiry-conversion tracking are not
implemented in this prototype. Metrics 2–5 are measurement designs, not
observed results. Proposed `call_logs`, `analytics_events` and
`voice_turns` would collect only the minimal fields described below.
The existing `inquiries` table provides the future accepted-inquiry
record; the visit-attribution columns and events do not yet exist.

### Five core system metrics and specifications

All percentages are numerator / denominator × 100. A zero denominator
means no measurement (not 0%). Use UTC timestamps and half-open reporting
windows [start, end). The retention periods below are proposed operational
policies, not an implemented purge or a claim of legal compliance.

| Metric and trigger events | Exact numerator / denominator | Data grain | Deduplication rule | Access role (RBAC) | Retention and data minimization | Operational decision |
| --- | --- | --- | --- | --- | --- | --- |
| **1. Sponsor CTR by neighborhood** (implemented). `sponsor_impression` on eligible server render; `sponsor_clicked` on validated redirect. Source: `sponsor_impressions` + `sponsors` + property ZIP at render. | N = COUNT(DISTINCT impression ID) with first click within 24 hours of render and before report end. D = COUNT(DISTINCT eligible clickable impression ID) rendered inside the reporting window, with known ZIP and property-detail placement. | One impression UUID; grouped by sponsor ID + property ZIP + report period. | Unique impression primary key; atomic update only WHERE clicked_at IS NULL, matching sponsor and impression; COUNT(DISTINCT id). Reloads are new renders, not unique visitors. Exclude legacy unknown ZIPs, nonclickable placements, explicit prefetch and unattributed clicks. | Existing admin (database `private.is_admin()`); RLS denies browser raw events. Sponsor-only rollups are a proposed `sponsor_client` role with ownership mapping, not current access. | 30 days raw; 365 days sponsor/ZIP daily rollups. No IP, caller ID, user agent or full property address in events. | Compare neighborhood engagement; adjust placement/creative or investigate low CTR before changing spend. |
| **2. Voice first-call resolution / successful inquiry completion rate** (proposed). `call_completed`, `inquiry_resolved`. Source: proposed `call_logs`, linked to existing inquiry/property when appropriate. | N = distinct eligible inquiry sessions whose first connected inbound call completes the inquiry without unresolved transfer/repeat contact for that issue within 24h. D = distinct sessions with a first connected inbound call started in the cohort and 24h observation elapsed; completed, failed or abandoned after connection count. | One pseudonymous inquiry-session ID + first call ID; grouped by listing or day. | Unique provider event ID; one call record per tokenized CallSid; rank calls by started_at + call ID and count the first only. Test calls excluded; repeat contact within 24h is not a new first call. | Admin reads aggregated results; `property_owner` reads own listing rollups through owner mapping; no raw caller identity exposed. | 30-day operational metadata; 365-day aggregated outcomes. No transcript, audio or phone number needed for metric. | Identify listings or prompts producing unresolved inquiries and revise answers or escalation flow. |
| **3. Webhook timeout / fallback transfer rate** (proposed). `webhook_started`, `webhook_failed`, `fallback_transfer`. Source: proposed `call_logs` and event table. | N = COUNT(DISTINCT eligible inbound call ID) experiencing one or more webhook timeouts or fallback transfers. D = COUNT(DISTINCT call ID) entering telephony webhook processing during the reporting window, after final disposition or timeout. | One tokenized CallSid + UTC day of call start. | Unique provider event ID; one logical call ID. Count the union of timeout and fallback outcomes once, even if both occur or provider retries. Exclude test events. | Existing admin equivalent; no sponsor/realtor access to infrastructure events. | 30 days raw status/timing; 365 days daily aggregate. Store outcome codes, not webhook bodies or phone numbers. | Diagnose provider outages; adjust webhook deadline and fallback capacity. |
| **4. Property inquiry conversion rate** (partially supported model; proposed measurement). `property_viewed`, `inquiry_submitted` after acceptance. Source: `properties`, `inquiries`, proposed `analytics_events`. | N = distinct eligible (listing ID, visit ID) pairs with an accepted inquiry for that listing attributed within 24 hours of the first view. D = distinct (listing ID, visit ID) pairs with a genuine detail-view start in reporting period and 24h observation elapsed. | Listing ID + random visit UUID; grouped by listing + UTC day. | One event id per view; dedup pair; accepted inquiry identifier unique; duplicate submissions/retries and test traffic do not count twice. | `property_owner` reads only owned listings using properties.owner_id = auth.uid(); existing admin reads aggregates. | 30 days pseudonymous event links; 365 days totals. Separate inquiry messages from analytics; no inquiry text or contact details in the rollup. | Identify properties with low conversion and improve descriptions, links, or inquiry form. |
| **5. Voice pipeline latency SLA adherence (<1000 ms)** (proposed). `voice_turn_started`, `first_audio_sent`, `voice_turn_timeout`. Source: proposed `voice_turns`. | N = COUNT(DISTINCT eligible turn ID) with elapsed monotonic milliseconds from end of user speech to first response audio strictly <1,000. D = COUNT(DISTINCT eligible started turn ID) whose deadline passed or completed; missing response, error and timeout are misses, not exclusions. | Tokenized call ID + turn ID; grouped by UTC day/provider/model. | Unique turn ID; first successful audio timestamp per turn; repeated callbacks ignored. One terminal outcome per turn; exclude test turns. | Admin only, using server-side telemetry permissions; no access to raw audio. | 30 days raw durations/status; 365 days daily aggregate/p95. No audio, transcript or phone number needed. | Identify latency regressions and tune provider/model, buffering, or fallback thresholds. |

### Executable metric: Sponsor CTR

The actual endpoint is `GET /api/analytics?from=<UTC ISO timestamp>&to=<UTC ISO timestamp>`.
It defaults to the last seven days, accepts at most a 30-day recent reporting
window, verifies a Supabase bearer token, and invokes:

```ts
const { data, error } = await supabase.rpc("sponsor_ctr_by_neighborhood", {
  p_from: window.from,
  p_to: window.to,
}).abortSignal(AbortSignal.timeout(5000));
```

Source: `src/app/api/analytics/route.ts`. The RPC is defined in
`supabase/migrations/20261218194500_add_sponsor_ctr.sql`; it checks the
existing admin helper before executing the exact following SQL aggregation.
`p_from` and `p_to` are bound timestamp parameters, not string concatenation.

```sql
with eligible as (
    select distinct i.id, i.sponsor_id, i.property_zip_code, i.occurred_at, i.clicked_at
    from public.sponsor_impressions i
    where i.placement = 'property-detail'
      and i.is_clickable
      and i.property_zip_code is not null
      and i.occurred_at >= p_from and i.occurred_at < p_to
  ),
  valid_clicks as (
    select distinct e.id
    from eligible e
    where e.clicked_at is not null
      and e.clicked_at >= e.occurred_at
      and e.clicked_at < p_to
      and e.clicked_at < e.occurred_at + interval '24 hours'
  )
  select e.sponsor_id, e.property_zip_code as neighborhood_zip,
    count(distinct e.id) as impressions,
    count(distinct c.id) as unique_clicks,
    round(100.0 * count(distinct c.id) / nullif(count(distinct e.id), 0), 2) as ctr_pct
  from eligible e left join valid_clicks c on c.id = e.id
  group by e.sponsor_id, e.property_zip_code
  order by e.sponsor_id, e.property_zip_code;
```

The click RPC separately applies the atomic deduplication predicate
`WHERE clicked_at IS NULL` alongside the matching sponsor/impression IDs,
known ZIP and 24-hour attribution window. The aggregate counts distinct
IDs even if a join is extended later. A ZIP with impressions but no clicks
returns 0%; if there are no eligible impressions, it returns no row.

Neighborhood is the property's ZIP at render, not the visitor's location
or sponsor's service ZIP. The click count measures validated redirects,
not purchases, actual page visibility, or unique human visitors. Explicit
prefetch and unattributed click URLs are excluded, but bot traffic/reloads
can still affect rendered impressions. This is a prototype engagement metric,
not billable advertising analytics.

### Test evidence and remaining setup

- Preliminary isolated PostgreSQL fixture test: one clicked impression plus one unclicked impression in ZIP 90001 produced 50.00%; one unclicked impression in ZIP 90002 produced 0.00%. Repeated, mismatched, expired and nonclickable clicks were rejected; anonymous/non-admin analytics and direct raw-event reads were denied. The admin helper was simulated in the fixture; these are synthetic regression results, not platform traffic.
- All 43 automated TypeScript tests, ESLint and the production build passed in development verification.

- The SQL migration must be applied to the existing development Supabase
  database before new telemetry can be collected.
- The 30/365-day retention schedule, sponsor-client ownership mapping,
  user-level voice instrumentation, and daily rollups remain proposed.
  A future deployment would need a scheduled aggregate-and-purge job and
  an access/retention audit; no automatic deletion is enabled here.
- Verify with a fictional Lab 6 sponsor and read-only
  `docs/telemetry-verify.sql`. Repeat the same click URL and confirm the
  first click is counted once. The unauthenticated analytics route must
  return HTTP 401. Capture actual output; do not fabricate user traffic.

### Local verification - December 18, 2026

The Supabase migration executed successfully.

| Neighborhood ZIP | Impressions | Unique clicks | CTR |
| --- | ---: | ---: | ---: |
| 90001 | 1 | 1 | 100.00% |
| 90002 | 1 | 0 | 0.00% |

Repeated clicks on the same impression were counted only once. An unauthenticated request to the analytics endpoint returned "Sign in required."

These results represent controlled testing with fictional listings and sponsors, not actual advertising performance. Authenticated admin API access was verified in an isolated SQL fixture, not through a live admin session.

