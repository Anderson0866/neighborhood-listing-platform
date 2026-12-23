# Evidence

## Chaos & Resilience Drill Log

Date: December 18, 2026

### Drill 1 - Database outage and recovery

- Stopped the local Supabase connection gateway.
- The website displayed a Service Temporarily Unavailable alert.
- The page remained functional.
- Restarted the gateway and used Retry Connection.
- All seven database listings returned.

Result: PASS

### Drill 2 - Image and external API failures

- Tested a deliberately broken property image.
- The fallback preserved the property card layout.
- Restored the normal image.
- Simulated an external RESO API returning HTTP 500.

Observed BullMQ results:

    Attempt 1: HTTP 500, retry scheduled in 2000 ms
    Attempt 2: HTTP 500, retry scheduled in 4000 ms
    Attempt 3: HTTP 500, retained in failed queue
    Job 1: failed, attempts made=3, reason=RESO HTTP 500
    Job 2: completed, attempts made=1, reason=none

All seven database listings remained available.

Result: PASS

### Drill 3 - Accessibility

Tested using Windows Narrator and keyboard navigation.

| Task | Result |
| --- | --- |
| Landmark navigation | PASS |
| Search filter labels | PASS |
| Sponsored content identification | PASS |
| Property information | PASS |
| Save favorite toggle | PASS |

All five checks were reported successful during manual testing.

### Implementation notes

The existing Next.js and Supabase architecture was retained. Database connectivity failure was simulated through a local gateway, and the RESO failure used a local mock endpoint with a real BullMQ worker. No hosted database records were intentionally modified during these drills.

Public production deployment was not tested.

## Go-To-Market Verification

- All 43 unit tests passed.
- ESLint and the production build passed.
- Both automated accessibility tests passed.
- The backend and frontend containers run as non-root users (`node` and `nginx`).
- A PostgreSQL backup was successfully created and restored using simulated listing data.
- Public deployment and GitHub CI verification are pending.