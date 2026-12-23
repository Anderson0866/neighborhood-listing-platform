# Go-to-market quality gate

The client directory serves NGINX, so Playwright and axe are installed in the existing root npm workspace while the tests live in client/tests. The sponsor is on the property detail page, so the browser visits both the listing page and the detail page. This tests actual focus order rather than assuming the sample selectors in the assignment.

## Local Windows verification

From the repository root in VS Code PowerShell, ensure Docker Desktop is running. Stop any running production stack first (without -v) to avoid the same container names and ports:
```powershell
docker compose --env-file .env.production.local -f docker-compose.prod.yml down
npm.cmd ci --ignore-scripts
npm.cmd run lint
npm.cmd test
npx.cmd playwright install chromium
docker compose --env-file ci/fixture.env -f docker-compose.prod.yml -f docker-compose.ci.yml up --build -d
curl.exe -fsS http://localhost/health
curl.exe -fsS http://localhost/api/properties
npm.cmd run test:a11y
```

The fixture serves synthetic records and sponsor responses; does not talk to real Supabase or require secrets. Check both tests pass. Take a screenshot of the result. Stop the fixture stack without deleting volumes:
```powershell
docker compose --env-file ci/fixture.env -f docker-compose.prod.yml -f docker-compose.ci.yml down
```

## GitHub

Push the branch and open a PR targeting main. The workflow runs lint, existing unit tests, the production Docker build, readiness checks and automated WCAG 2.1 A/AA and keyboard tests. No hosted secrets are needed. Download the Playwright report from Actions if there is a failure; fix failures before merging. In repository settings protect main, require one approval and require build-and-audit to pass. If an approval cannot be obtained, keep the PR open and do not bypass the rule.

## Accessibility correction

The first axe scan flagged WCAG 2.1 SC 2.5.3 (label in name) on favorite buttons. The visible text and accessible name now share the phrase “Save favorite”, with a heart icon and aria-pressed indicating the state.

## AI assistance and verification

ChatGPT assisted with adapting the assignment's example architecture, drafting the tests, CI fixture, workflow and runbook. Synthetic database responses are a CI test strategy, not evidence of real stakeholder data or production readiness. Record local, CI, staging and recovery verification separately. Automated tests do not establish full WCAG conformance.

## Preparation results

During patch preparation, the Next.js production build, ESLint, all 43 existing unit tests and both Playwright tests passed using a local standalone Next.js process, synthetic HTTP fixture, Chromium and the memory rate limiter. The initial axe failure was reproduced and corrected. The production Docker/Redis stack and GitHub Actions still need to be run in their intended environments. Live staging and database recovery are pending.
