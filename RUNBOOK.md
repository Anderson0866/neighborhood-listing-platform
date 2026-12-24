# Production Operations Runbook

## 1. Service endpoints and design

Live staging URL: **http://77.113.108.27/**. 
Hosting provider: AWS EC2 (Ubuntu 24.04 LTS).

Deployed application commit: `784fa20`.

- Frontend: `http://<SERVER_IP>/` (NGINX port 80 -> 8080).
- Public read-only listing API: `http://<SERVER_IP>/api/properties` through NGINX.
- Liveness: `http://<SERVER_IP>/health`; check `/api/properties` separately for database readiness.
- Direct API: `http://127.0.0.1:5000/health` on the server only.
- Database: existing hosted Supabase PostgreSQL; Redis runs in the private Compose network.
- No separate Express or Vite process exists in this repository.

Use synthetic class data only. A public HTTP staging address is for viewing the demo, not logging in or collecting private information. Require HTTPS before real user traffic. Do not publish port 5000, 6379, or database ports. Restrict SSH to the administrator's IP. Never commit .env files or paste keys into screenshots.

## 2. Deploy and update

On the AWS server, Docker commands are executed with sudo.
Use an Ubuntu 24.04 VM, preferably eligible free cloud credits. Install Docker Engine and the Compose plugin using the official Ubuntu instructions (https://docs.docker.com/engine/install/ubuntu/). Allow SSH only from your IP and HTTP port 80 for the demonstration. Confirm cloud costs and keep the server available through grading.

```bash
git clone --branch feature/go-to-market https://github.com/Anderson0866/neighborhood-listing-platform.git
cd neighborhood-listing-platform
umask 077
cp .env.example .env.production.local
chmod 600 .env.production.local
openssl rand -hex 32
nano .env.production.local
```

Enter the existing development Supabase URL and keys securely, the generated RATE_LIMIT_SECRET, FRONTEND_URL=http://<SERVER_IP>, and CLIENT_BIND_HOST=0.0.0.0. The API and Redis remain private. Local default is loopback.

```bash
docker compose --env-file .env.production.local -f docker-compose.prod.yml config --quiet
docker compose --env-file .env.production.local -f docker-compose.prod.yml up --build -d
docker compose --env-file .env.production.local -f docker-compose.prod.yml ps
curl -fsS http://localhost/health
curl -fsS http://localhost/api/properties
docker exec real_estate_api_prod whoami
docker exec real_estate_client_prod whoami
git rev-parse HEAD
```

Expected users: node and nginx. Record the actual commit and public address. Check the 1/2/3-column layout, filters and browser console. A successful liveness check alone does not prove Supabase is reachable.

For updates, record the running commit before pulling the approved release branch. When the team's changes have been reviewed and merged into main, use main; until then the demo uses the specific reviewed branch/commit.

```bash
git rev-parse HEAD
git fetch origin
git pull --ff-only origin feature/go-to-market
docker compose --env-file .env.production.local -f docker-compose.prod.yml up --build -d
curl -fsS http://localhost/health
curl -fsS http://localhost/api/properties
```
### Live accessibility verification

Run the following commands from the local Windows PowerShell
terminal to test the public AWS deployment:

```powershell
$env:A11Y_BASE_URL = "http://77.113.108.27"
$env:A11Y_SPONSORED_PROPERTY = "/properties/8a9de889-6dc2-47de-908a-c00d79c0d1b0"
npm.cmd run test:a11y
Remove-Item Env:A11Y_BASE_URL
Remove-Item Env:A11Y_SPONSORED_PROPERTY
```

Expected result: both accessibility tests pass.

## 3. Manual data refresh / MLS drill

There is no production MLS connector or authenticated trigger-sync route in this version. Do not call a nonexistent endpoint. The previous chaos assignment implements a local RESO mock and BullMQ worker. See EVIDENCE.md and docker-compose.chaos.yml for the offline simulated failure drill. To verify current approved property data, call /api/properties and review the Supabase table in its dashboard. Do not send test records to a real MLS service.

## 4. Database backup and recovery

The database is hosted by Supabase, so the local production stack has no PostgreSQL container to pg_dump. Use a protected database connection URI from the Supabase Connect panel (session pooler or direct connection where reachable). Use a PostgreSQL client version compatible with the server. See https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore .

For a logical public-schema backup from a trusted operator machine:

```bash
umask 077
mkdir -p "$HOME/neighborhood-backups"
read -rsp "Source database connection URI: " SOURCE_DB_URL; echo
backup="$HOME/neighborhood-backups/public-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --dbname="$SOURCE_DB_URL" --format=custom --schema=public --no-owner --no-privileges --file="$backup"
unset SOURCE_DB_URL
pg_restore --list "$backup"
sha256sum "$backup"
```

This is an application-schema backup, not a full Supabase Auth/Storage/role backup. Back up those separately if needed using Supabase's documented full-project backup procedure. Protect and retain backups outside the public repository.

Restore into a separate disposable Supabase-compatible database with required roles/extensions/auth schema and no conflicting public tables. Verify the destination is not production before entering it. Stop on an error; do not run --clean, DROP, or restore on the live database.

```bash
read -rsp "ISOLATED restore-test database URI: " RESTORE_DB_URL; echo
pg_restore --dbname="$RESTORE_DB_URL" --exit-on-error --no-owner --no-privileges "$backup"
psql "$RESTORE_DB_URL" -v ON_ERROR_STOP=1 -c "select count(*) from public.properties;"
unset RESTORE_DB_URL
```

Compare record counts with the source, inspect constraints, and run the app against the restored test instance if authorized. If schema dependencies or existing objects conflict, rebuild the isolated target using the official Supabase restore guide. Never overwrite the source to test restoration.

For a no-cost backup/restore command rehearsal, use a disposable PostgreSQL container containing synthetic data only:

```bash
docker run --name gtm-backup-drill -e POSTGRES_PASSWORD=drill-only-password -d postgres:17-alpine
# Wait until pg_isready reports accepting connections.
docker exec gtm-backup-drill pg_isready -U postgres
docker exec gtm-backup-drill psql -U postgres -v ON_ERROR_STOP=1 -c "CREATE TABLE demo_listing (id int PRIMARY KEY, title text); INSERT INTO demo_listing VALUES (1,'Synthetic listing');"
docker exec gtm-backup-drill pg_dump -U postgres -Fc -d postgres -f /tmp/drill.dump
docker cp gtm-backup-drill:/tmp/drill.dump ./drill.dump
docker exec gtm-backup-drill createdb -U postgres restore_test
docker exec gtm-backup-drill pg_restore -U postgres --exit-on-error -d restore_test /tmp/drill.dump
docker exec gtm-backup-drill psql -U postgres -d restore_test -c "SELECT * FROM demo_listing;"
docker rm -f -v gtm-backup-drill
```

Expected result: one matching row. This rehearsal does not verify recovery of hosted Supabase data; record actual results only after running it. These commands also work in PowerShell because docker cp transfers the binary archive. Never commit drill.dump or database backups.

## 5. Emergency rollback

Identify the recorded last known good commit. Stop updates and preserve current logs and a database backup before any schema recovery.

```bash
git log -5 --oneline
git switch --detach <GOOD_COMMIT_HASH>
docker compose --env-file .env.production.local -f docker-compose.prod.yml up --build -d
curl -fsS http://localhost/health
curl -fsS http://localhost/api/properties
```

Check the UI and service users again. Do not automatically reverse database migrations: verify compatibility and use the approved recovery plan. To return to the current demo release, switch back to feature/go-to-market and rebuild. On a future main release, switch back to main.

## 6. Final sign-off

| Check | Evidence / status |
| --- | --- |
| GitHub Actions build-and-audit | Passed on initial PR; recheck after final updates |
| Non-root service | PASS - node and nginx verified on AWS |
| Chaos drills | PASS - documented in EVIDENCE.md |
| Automated accessibility | PASS - both live Playwright tests passed |
| Manual screen reader testing | PASS - Windows Narrator |
| Responsive design | PASS - mobile, tablet and desktop |
| Browser console | PASS - no errors observed on homepage |
| Live staging URL | http://77.113.108.27/ |
| Backup/restore rehearsal | PASS - isolated synthetic PostgreSQL data |
| Hosted database recovery | Not tested |
| Rollback | Procedure documented; not executed |
| Branch protection | Configured; final verification pending |

CI fixture is simulated; it does not verify hosted RLS, SQL backup, or live data. Keep the synthetic fixture off the public staging VM. When grading is complete, terminate unused cloud resources and check billing.
