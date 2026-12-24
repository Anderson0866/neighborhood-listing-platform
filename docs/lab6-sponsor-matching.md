# Lab 6 sponsor matching decision and evidence

## Eligibility and tie-breaking

The property detail page derives the ZIP from the listing. The Supabase query
returns campaigns that are approved, active, assigned to `property-detail`,
and within their start-inclusive, end-exclusive date window. A sponsor needs
an exact service ZIP or a service ZIP within 10 miles. The query projects only
the fields needed by selection and display. `selectSponsor(context, candidates)`
checks these rules independently and uses an injected timestamp.

Higher priority wins. Equal priority uses ascending sponsor ID so the same
fixture has the same result regardless of candidate order. Exact matches and
nearby matches both enter this ranking. The home page's earlier fixture banner
was retired so the site has one contextual placement. The property detail page
shows **Sponsored** with the selected campaign or **Neighborhood resources**
when there is no eligible sponsor.

Distance uses straight-line separation between internal points from the U.S.
Census Bureau's 2024 ZIP Code Tabulation Area Gazetteer Files. The class demo
covers 90001, 90002, and 94103. ZIPs outside that dataset can still match
exactly. An internal point approximates an area and distance may differ from
actual travel distance.

[2024 Census Gazetteer Files](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2024.html)

## Impressions and clicks

A rendered sponsor placement schedules one insert after the page response.
The event records sponsor ID, placement, timestamp, and the coarse page type.
It stores no IP address, caller identity, listing ID, ZIP, or personal traits.
The event measures a server-rendered placement. Reloads can produce more
events. Actual viewport visibility is outside this measurement.

The **Visit** link uses the sponsor ID. The route rechecks approval, active
status, placement, and the current campaign window. It accepts an absolute
HTTPS destination without user credentials from the saved record and sends an
uncached redirect. The request's query string cannot set the destination.

## Run the tests

From the project folder in PowerShell:

```powershell
npx tsx --test tests/select-sponsor.test.ts tests/sponsor-distance.test.ts tests/sponsor-destination.test.ts
```

The 13 tests cover exact and nearby ZIPs, date boundaries, inactive and
unapproved sponsors, wrong placement, invalid distances, priority and ties,
empty candidates, unknown ZIP points, and destination validation. These
tests passed against the patch in Node 24.

## Verify with development Supabase

1. Check whether `20261118214257_add_sponsor_eligibility.sql` is already applied
   in the existing Lab 5 development database. Apply it only if the campaign
   columns are absent. Apply
   `supabase/migrations/20261207083000_add_sponsor_impressions.sql` once. Use
   the project's existing migration workflow, or run the files in the
   development project's SQL Editor if the project uses manual SQL.
2. Run `docs/lab6-demo.sql` in the development project's SQL Editor. It
   uses an existing Lab 5 `property_owner` profile and creates a fictional
   campaign and three properties with fixed demo IDs.
3. Confirm that the local app has `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
   and the server-only `SUPABASE_SECRET_KEY` for that development database.
   Keep the key values in local or deployment environment settings. Run
   `npm run dev` and open the routes below on your local server. For Vercel
   evidence, set equivalent preview variables and use the preview origin.

| Demo | Property route | Expected result with the demo campaign |
|---|---|---|
| Exact ZIP | `/properties/00000000-0000-4000-8000-000000000601` | ZIP 90001 selects Fictional Neighborhood Moving and displays Sponsored. |
| Nearby ZIP | `/properties/8a9de889-6dc2-47de-908a-c00d79c0d1b0` | ZIP 90002 selects the same sponsor by distance and displays Sponsored. |
| Outside service area | `/properties/00000000-0000-4000-8000-000000000604` | ZIP 94103 shows Neighborhood resources when no other campaign matches. |

4. Verify the demo click route and inspect its `Location` header. The
   redirect response should be 307 and point to `https://example.com/`.
   The unknown sponsor should return 404.

```powershell
curl.exe -i "http://localhost:3000/api/sponsors/00000000-0000-4000-8000-000000000602/click?url=https://example.org/"
curl.exe -i "http://localhost:3000/api/sponsors/00000000-0000-4000-8000-999999999999/click"
```

5. After viewing an eligible detail page, check the impression in SQL Editor.

```sql
select sponsor_id, placement, occurred_at, page_context
from public.sponsor_impressions
where sponsor_id = '00000000-0000-4000-8000-000000000602'
order by occurred_at desc
limit 5;
```

6. Run `docs/lab6-query-plan.sql`. Attach the actual scan type, returned row
   count, execution time, and buffer usage to the PR. The patch adds no
   matching indexes. Decide whether an index is justified from the plan
   and fixture size.

## PR evidence to attach

- Sponsor policy and tie-breaker from this note.
- Actual test output, three demo outcomes, and click and impression checks.
- Query plan output and index decision.
- [AI collaboration log](ai-log-sponsor-selection.md) with both tools,
  accepted and rejected suggestions, verification, and commit SHA.
- Partner's GitHub review and the follow-up commit or explanation for each
  finding acted on. List each student's attributable contribution.


## Observed query performance

The Supabase EXPLAIN plan used a sequential scan on sponsors.
It returned two eligible campaigns and filtered out two rows.
Quicksort used 25 kB. Execution took 0.718 ms with 13 shared
buffer hits and no reads reported. No new index was added because
the scan finished in under 1 ms on the four-row demo dataset.