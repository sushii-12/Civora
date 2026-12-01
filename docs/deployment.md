# Civora deployment checklist

Civora is prepared for a Vercel frontend, a Render Python web service, and managed PostgreSQL. The checkout and these files have been prepared locally. Platform setup, deployment, and account provisioning are operator steps to perform after approval.

## 1. Prepare the release

- [ ] Review the prepared changes and choose the Git repository, branch, and exact commit that both platforms will build. The prepared changes are in this local checkout. Check any existing auto-deploy settings before pushing or connecting a repository.
- [ ] Choose the final frontend and API HTTPS hostnames. Use a stable frontend hostname for the CORS entry. Keep previews and staging on separate API and database environments.
- [ ] Choose a database plan with the backup and restore capabilities you need. Choose the Render service region before creating the service. If using Render Postgres, put the database and service in the same region and account. [Render Postgres networking and TLS](https://render.com/docs/postgresql-creating-connecting)
- [ ] Approve the compute plan. The included Blueprint specifies the paid Starter web service so it can use Render’s pre-deploy command and an interactive operator shell. Applying the Blueprint can create resources and start the first deploy even though automatic redeploys are disabled. [Render deployment steps](https://render.com/docs/deploys#pre-deploy-command) · [Render shell support](https://render.com/docs/ssh)

## 2. Configure managed PostgreSQL and Render

- [ ] Create a dedicated, empty production database and a database role scoped to that database and schema. The role used by the included pre-deploy command needs schema creation and migration privileges. The database name must not end in `_test`, which Civora reserves for isolated tests.
- [ ] Prefer a direct database connection for Alembic. With Render Postgres, use the internal hostname in the same account and region and set `sslmode=require` to prevent plaintext fallback. With another managed provider, use its required TLS and certificate parameters. Confirm the provider’s network allowlist or private connectivity from Render, including the pre-deploy environment. [Render database connection settings](https://render.com/docs/postgresql-creating-connecting#connect-to-your-database)
- [ ] Set Render-only environment variables before the first deploy. Convert the provider URI scheme to `postgresql+psycopg://`, preserving its encoded credentials and query options. The URL must name a database. Store credentials and the signing key in Render’s environment settings, with access restricted to trusted operators.
- [ ] Use the following settings when creating the web service manually, or review the included [Render Blueprint](../render.yaml) before applying it. Set `region` in the Blueprint if the desired service region differs from Render’s default. [Render FastAPI deployment](https://render.com/docs/deploy-fastapi) · [Render Blueprint fields](https://render.com/docs/blueprint-spec) · [Render Python version settings](https://render.com/docs/python-version)

| Render setting | Value |
| --- | --- |
| Service | Python web service, paid Starter in the Blueprint |
| Root directory | `backend` |
| Python | `3.14.10`, pinned through `PYTHON_VERSION` |
| Build command | `python -m pip install -r requirements.txt` |
| Pre-deploy command | `python -m alembic upgrade head && python -m alembic current --check-heads` |
| Start command | `python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"` |
| Health check path | `/ready` |
| Automatic redeploys | Off in the Blueprint |

The working directory makes `app.main:app`, `requirements.txt`, `alembic.ini`, and the migration scripts available. The start command uses the Render-assigned port and starts one Uvicorn process. Migrations run in the pre-deploy phase before the new process receives traffic. Services without the required pre-deploy feature need a separate, authorized migration run from a trusted host with access to the database. [Render deployment steps](https://render.com/docs/deploys#deploy-steps)

| Render variable | Production value |
| --- | --- |
| `CIVORA_ENV` | `production`. The code defaults to this mode and ignores local dotenv files. |
| `DATABASE_URL` | Required. Managed PostgreSQL URI using `postgresql+psycopg://` and the provider-appropriate TLS options. |
| `JWT_SECRET_KEY` | Required. Generate a unique random key in the approved secret manager. HS256 requires at least 32 bytes. Keep the key consistent across instances of this environment. |
| `CORS_ORIGINS` | Required for the split deployment. JSON array of exact frontend HTTPS origins, such as `["https://civora.example.org"]`. Use scheme and hostname, without a path or trailing slash. |
| `PYTHON_VERSION` | `3.14.10`. The Blueprint sets the value. |
| `PORT` | Provided by Render. |
| `JWT_ALGORITHM` | Optional. Defaults to `HS256`. HS384 and HS512 are supported and require at least 48 and 64 bytes respectively. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Optional. Defaults to `30`. If set, use a positive integer. |

### Database migration gate

- [ ] Confirm the displayed database host, name, and schema with the database owner before running the first migration. Capture the provider’s restore point before migrations on a database that contains data.
- [ ] Rehearse `python -m alembic upgrade head` from the same approved commit on a fresh managed staging database. From `backend/`, run `python -m alembic current --check-heads` and `python -m alembic check`. The expected single head for this checkout is `e81936b5576d`. The six application tables should be empty on first install, including `users`.
- [ ] Use a single migration runner for the target database. Treat any nonzero exit as a release blocker and inspect the database revision before retrying. The initial migration chain creates tables and constraints. The last revision adds nullable coordinates and a coordinate-pair constraint. Application data is populated only through normal authorized workflows.

## 3. Configure Vercel

- [ ] Set the Vercel Root Directory to `frontend`. The included [Vercel project file](../frontend/vercel.json) uses the Vite preset, `npm ci`, `npm run build`, and `dist`. The package pins Node.js `26.x`. [Vercel monorepos](https://vercel.com/docs/monorepos) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [ ] Set the production build variable `VITE_API_BASE_URL` to the exact Render HTTPS origin, such as `https://civora-api.example.org`. This setup calls Render directly. The Vercel rewrite serves the React app and provides no API proxy for `/api`. A Vite release build requires an explicit API address and ignores local dotenv files. A changed build-time value requires rebuilding the frontend. [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [ ] Optionally set `VITE_CONTACT_EMAIL`, `VITE_MAP_TILE_URL`, and `VITE_MAP_ATTRIBUTION`. Frontend values are public in the bundle. Keep backend secrets exclusively on Render. Give any enabled Preview environment its own API origin. Allow only stable, approved frontend origins in the corresponding API.
- [ ] Verify that `/`, `/citizen`, `/worker`, `/admin`, and a nested route such as `/admin/reports` load when opened directly or refreshed. Signed-out visitors should be redirected to the matching sign-in screen. Verify that the browser loads JavaScript, styles, and images with their actual content types. [Vite SPA routing on Vercel](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas)

## 4. Verify health, CORS, and staff access

- [ ] After the approved Render deploy, confirm `GET /health` returns HTTP 200 from the app and `GET /ready` returns HTTP 200 with `{"status":"ready"}`. An unavailable database should return HTTP 503 on `/ready`. Readiness verifies database connectivity. Check the Alembic revision separately. Inspect Render’s health and deploy logs. [Render HTTP health checks](https://render.com/docs/health-checks)
- [ ] Check login and Bearer-authenticated request preflights from the actual Vercel origin. The API should echo that exact origin in `Access-Control-Allow-Origin`. An unlisted origin must receive no allow-origin header. The unauthenticated `/auth/me` endpoint should still return HTTP 401.

```sh
API=https://civora-api.example.org
FRONTEND=https://civora.example.org

curl -fsS "$API/health"
curl -fsS "$API/ready"
curl -i -X OPTIONS "$API/auth/login" -H "Origin: $FRONTEND" \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'
curl -i -X OPTIONS "$API/auth/me" -H "Origin: $FRONTEND" \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'
curl -i -X OPTIONS "$API/auth/me" -H 'Origin: https://unlisted.example.org' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'
curl -i "$API/auth/me" -H "Origin: $FRONTEND"
```

- [ ] After migrations are at head, an authorized operator can provision approved staff through the Render shell or SSH with a TTY. Use the deployed `backend` service directory and its injected production environment. Provide each approved email and name through the shell variables below. Enter unique passwords of at least 16 characters at the hidden prompts. The CLI hashes passwords with Argon2id and refuses noninteractive input, duplicate emails, and reserved production addresses. Save the worker ID for the Admin assignment form. No provisioning command belongs in build, pre-deploy, or startup. [Render shell and SSH](https://render.com/docs/ssh)

```sh
python -m app.provision admin "$APPROVED_ADMIN_EMAIL" "$APPROVED_ADMIN_NAME"
python -m app.provision worker "$APPROVED_WORKER_EMAIL" "$APPROVED_WORKER_NAME"
```

- [ ] Have the approved staff sign in using the actual Vercel site. Confirm the normal dashboard for each role, correct denial of wrong-role routes and requests, and HTTPS browser behavior on the deployed origins. Initial operational tables should still show empty states until actual records are created.

## 5. Rollback

- [ ] Record the successful Render and Vercel deployment IDs, exact commit, migration revision, and database restore point. Confirm artifact retention and who can restore or roll back each service.
- [ ] If the frontend regresses, restore a known-good Vercel deployment whose embedded API URL and client contract still match the active API. An instant rollback restores the previous build’s public settings. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)
- [ ] If the API regresses, confirm that the target artifact is compatible with the database’s current schema and intended environment values before choosing Render Rollback. Render can reuse settings from the target deploy for the rollback, including its environment variables. Verify both health endpoints and role access after the rollback. [Render rollback behavior](https://render.com/docs/rollbacks)
- [ ] Treat database recovery as its own operation. A platform rollback does not reverse a committed Alembic migration. The latest Alembic downgrade drops saved coordinates and earlier downgrades can drop tables. Prefer an additive forward fix or restore into a separate database first, verify recovery, and then perform any approved cutover.

## Local verification and remaining checks

| Area | Verified locally |
| --- | --- |
| Build configuration | Render’s Blueprint passed its published schema. Vercel’s used configuration fields passed the published schema and its rewrite compiled with Vercel’s routing utility. |
| Dependencies | The frontend installed from the lockfile and built on Node.js 26.13.1. All pinned backend dependencies resolved to Linux x86-64 wheels for CPython 3.14.10. The application ran locally on Python 3.14.5. |
| Render application behavior | Uvicorn started from `backend` using the configured port on loopback. Verified liveness, readiness, unauthenticated access, and real CORS preflights for the allowed HTTPS origin and rejection of unlisted origins. |
| Vercel routing | A local server applied the compiled Vercel rewrite after files. Eight direct routes served the SPA, and assets kept their content types. In the browser, direct Citizen, Worker, Admin, and nested Admin visits reached the right sign-in screen. The release assets contained the configured HTTPS API origin. |
| Database and provisioning | The seven migrations reached a single head on a clean local PostgreSQL-compatible PGlite database. Reapplying the upgrade was a no-op and Alembic reported no drift. All six application tables had zero rows. Reviewed the hidden-input provisioning path and verified that the CLI rejected noninteractive input without creating an account. |

Managed PostgreSQL TLS, role permissions, and a native staging migration still need verification. The workspace blocked native PostgreSQL shared-memory startup, so the local migration rehearsal used PGlite. The actual Render build and pre-deploy environment, Vercel routing at the CDN, final browser origins, and interactive staff provisioning from the deployed Render service remain operator checks. This rehearsal created no cloud resources, demo records, or staff accounts.
