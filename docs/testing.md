# Civora testing

## Run the checks

Create a dedicated PostgreSQL database whose name ends in `_test`, such as `civora_test`. From `backend/`, copy `.env.test.example` to `.env.test` and fill in the test-only database credentials and signing key. Generic `DATABASE_URL` and `JWT_SECRET_KEY` values are ignored in test mode.

```sh
export CIVORA_ENV=test
alembic upgrade head
python -m unittest discover -s tests -v
python test_schemas.py
alembic check
python -m app.provision admin e2e-admin@example.com "Test Administrator"
python -m app.provision worker e2e-worker@example.com "Test Worker"
python -m app.provision worker e2e-other-worker@example.com "Test Worker Two"
python -m uvicorn app.main:app
```

For browser tests, start the frontend dev server with `VITE_API_BASE_URL` set to the test API origin. The browser test runner blocks writes to other origins. For an API-only run the frontend can stay stopped.

```sh
VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev -- --mode test
```

Set `CIVORA_E2E_PASSWORD` to the test staff password. Use `CIVORA_E2E_ADMIN`, `CIVORA_E2E_WORKER` and `CIVORA_E2E_OTHER_WORKER` for different test account addresses. Set `CIVORA_E2E_JWT_SECRET` to the test API’s HS256 key to run the signed expired-token check. Set `CIVORA_API_URL` and `CIVORA_WEB_URL` to the service origins when using ports other than 8000 and 5173.

```sh
npm ci
VITE_API_BASE_URL=/api npm run build
npm run test:api
npx playwright install chromium
npm run test:e2e
```

The runner checks the test-only API mode marker and database readiness before creating records. The following results describe the initial integration. [Latest production data audit](production-data-audit.md)

## Verification results

| Check | Observed result |
| --- | --- |
| Frontend build | TypeScript and the Vite production build passed. |
| Schema and migration | All five existing schema checks passed. Alembic applied all migrations from an empty database and detected no schema drift. A point created at the previous revision retained its capacity, estimated fill and active status after upgrading. Its new coordinates were null. |
| Live API suite | Four tests passed against FastAPI. They exercised role checks, invalid credentials, expiry, concurrent duplicate registration, coordinate validation and clearing, nearest-point ordering, missing or inactive QR codes, QR verification without a deposit, worker ownership, task transitions, overlapping deposit and assignment updates, and report submission and resolution. |
| Public and authentication | Verified homepage navigation and all three role links. Verified citizen signup, invalid sign-in, the three destination dashboards, session restoration after reload, logout, wrong-role navigation and session recovery after stopping and restarting the API. |
| Citizen browser workflow | Verified location sorting and denial fallback with simulated positions, map markers and detail navigation, manual QR fallback, camera QR decoding from a simulated camera stream containing the API-generated QR, report submission, and persistent report history. |
| Worker browser workflow | Verified assigned tasks and fill values, destination and location markers, the external directions link, starting and completing a collection, fill reset, and the empty current-assignment state. |
| Admin browser workflow | Verified the dashboard and management navigation, point creation and coordinate editing, QR preview and print/download controls, waste deposit records, collection request creation, worker assignment, and report review and resolution. |
| Responsive layout | Inspected the homepage at 1,440 px and checked the homepage, Citizen and Worker layouts at 390 px. The mobile layouts fit the viewport. |

The API and browser checks used synthetic records in a local PGlite PostgreSQL engine reached through the PostgreSQL wire protocol. The workspace blocked the native PostgreSQL daemon’s shared-memory startup. Overlapping requests were exercised against that test engine. Independent PostgreSQL server processes and production locking behavior still need verification.

The browser workflows above were checked in the Codex browser. The packaged Playwright browser suite was discovered successfully. The workspace blocked headless Chromium and Firefox startup, so those automated browser cases were exercised manually instead. A physical phone camera, native map app handoff and a printed sign remain unverified. No production configuration or deployment was exercised.
