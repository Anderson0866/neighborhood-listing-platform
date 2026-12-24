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

Public deployment had not yet been tested at the time of the December 18 drills.

## Go-To-Market Verification

Date: December 23, 2026

### Build and Deployment

- All 43 unit tests passed.
- ESLint and the production build passed.
- GitHub CI build-and-audit passed on PR #11.
- Successfully deployed the application to AWS EC2.
- Operating system: Ubuntu 24.04 LTS.
- Deployed application commit: 784fa20.
- Redis reported a healthy status.
- The application health endpoint returned a healthy status.
- The properties API returned HTTP 200.
- The backend and frontend containers run as non-root users (node and nginx).

Live website: http://77.113.108.27/

### Responsive Design

| Screen size | Resolution | Columns | Result |
| --- | --- | --- | --- |
| Mobile | 375 x 812 | 1 | PASS |
| Tablet | 768 x 1024 | 2 | PASS |
| Desktop | 1440 x 900 | 3 | PASS |

No browser console errors were observed when loading the homepage.
Sponsored content and the missing-image fallback were also verified
on the live website.

### Live Accessibility Testing

| Test | Result |
| --- | --- |
| WCAG 2.1 A/AA automated scan | PASS |
| Automated keyboard navigation | PASS |
| Property type filter announcement | PASS |
| Minimum and maximum price announcements | PASS |
| Search button announcement | PASS |
| Property details link announcement | PASS |
| Save favorite button announcement | PASS |

Both Playwright tests passed against the public AWS deployment
in 12.5 seconds.

The tests were updated to select an eligible sponsored property
instead of assuming that the first listing always has a sponsor.

### Backup and Recovery

A PostgreSQL backup was successfully created and restored using
synthetic listing data in an isolated Docker container.

Result: PASS for the backup and restore rehearsal.

Recovery of the hosted Supabase database has not been tested.

### Deployment Limitations

The public staging website currently uses HTTP and synthetic
class demonstration data. HTTPS must be configured before
collecting sensitive information or launching commercially.