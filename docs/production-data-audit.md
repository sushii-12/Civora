# Civora production data and configuration audit

Audited 1 December 2026. This covers the source checkout, release bundle, and isolated runtime checks for the Admin, Citizen, and Worker dashboards.

## What the audit found before changes

| Area | Finding |
| --- | --- |
| Dashboard statistics | Admin’s five summary cards, charts, and activity feed were derived from API records. No hardcoded metric totals or fabricated activity rows were found. Chart calculations initialized unavailable values to zero internally, although rendering already distinguished a failed source. |
| Citizen and Worker records | Both dashboards used the shared Axios client and existing FastAPI routes. Points, reports, assignments, and capacity were backed by database records. Worker capacity calculations run on the values returned by the API. |
| Display placeholders | Loading skeletons, form examples, empty-state copy, chart labels and colours, and the generated homepage photograph are presentation assets. Labels such as `Point #42`, `Worker #42`, and `Citizen #42` render identifiers from returned records. The QR sample and login email example are input hints. |
| Test users and records | Playwright defined placeholder staff email addresses, a shared default password, generated citizen accounts, a Bengaluru collection point fixture with coordinates and capacity, and request, deposit, assignment, report, and expired-token cases. The schema smoke script also constructs example point, deposit, and report requests in memory. |
| Mock responses and sensor data | The production import graph had no API mock service, seed data import, or dashboard demo switch. Playwright simulated browser geolocation and camera input while using live backend responses. A workspace-only preview utility from the original build generated a test point and supplied browser sensor fixtures. |
| Seed execution | Application startup and every Alembic revision were audited. No automatic fixture loader or default staff user was found. Playwright and the workspace preview utility could write fixture records when run. The Playwright target could previously be redirected without checking the server environment. |
| Environment defaults | Development and production shared the backend dotenv settings model. The frontend build could fall back to a localhost API. Production accepted local CORS defaults and a short or sample JWT key. |
| Failures and provisioning | Primary data sources generally had explicit loading, empty, and error states. Some Admin lookups silently fell back to record IDs. A failed point lookup could omit a Citizen report’s selected point. The API client accepted a successful HTTP response without checking its media type or collection shape. Staff provisioning already used an explicit CLI, Argon2 hashing, and a production-independent user schema. |

Fixture sources are in [Playwright fixtures](../frontend/e2e/fixtures.ts), [API integration cases](../frontend/e2e/api.spec.ts), [browser integration cases](../frontend/e2e/browser.spec.ts), and [schema smoke checks](../backend/test_schemas.py). Scratch preview utilities and local fixture databases live outside the source checkout and release bundle.

## What changed

- **Fixture isolation.** Playwright now requires an explicit test staff password, the test-only environment header, and successful database readiness before it can run. Browser tests block writes to other origins. The workspace-only sample preview now requires a ready local test API before it seeds its point. The fixture users, records, and sensor simulations remain available for testing.
- **Configuration.** Development reads `.env` when explicitly selected. Testing reads `.env.test` and uses separate `CIVORA_TEST_*` settings. Production reads injected settings, defaults to a same-origin CORS policy, and rejects short or documented placeholder signing keys. Test mode requires a PostgreSQL database named with the `_test` suffix. Test and production connections and migrations also verify the database name reported by PostgreSQL. Release frontend builds ignore dotenv files and require an explicit same-origin path or HTTPS API address.
- **Data and failure states.** Admin chart series are computed only from successfully loaded rows. Failed Admin location lookups show retryable alerts while retaining any actual IDs returned by other endpoints. The shared client rejects unexpected media types and malformed collection envelopes. Citizen reports preserve an unresolved selection and require the citizen to change it or explicitly remove it before submitting. Process liveness and database readiness have separate endpoints.
- **Admin provisioning.** Public registration still creates only citizens. Operators use the existing trusted-shell command with hidden password entry. Production provisioning rejects reserved example or test domains and passwords shorter than 16 characters. The command rejects duplicate emails without overwriting an existing account. JWT verification now requires the subject and expiry claims.

See the [environment setup](../README.md), [integration test instructions](testing.md), and [API contracts](api.md).

## Dashboard sources

| Dashboard | Production sources and empty results |
| --- | --- |
| Admin | Collection points, waste deposits, collection requests, worker assignments and reports use their FastAPI list endpoints. A confirmed empty dataset produces zero counts, empty charts and activity, and empty management tables. An unavailable metric is labelled **Unavailable**. |
| Citizen | The active and nearby collection-point endpoints provide the map and list. The citizen report endpoint provides personal history. Successfully loaded empty datasets show no active points or no reports submitted. |
| Worker | The signed-in worker’s assignment endpoint supplies its owned tasks, point details, estimated fill and request status. A successful empty response shows separate empty states for current and completed assignments. |

## What was verified

| Check | Result |
| --- | --- |
| Build and release bundle | TypeScript and the Vite release build passed with `/api`. Missing API configuration, local HTTP, localhost HTTPS, and a protocol-relative URL were rejected. A scan of the built assets found none of the identified account, credential, fixture, or localhost API signatures. |
| Environment and database | Four configuration tests and five schema checks passed. Alembic upgraded a fresh isolated test database and reported no drift. Production mode rejected a connection that reported a test database name, and an independent production-mode instance accepted its own database and its configured HTTPS origin. The Playwright preflight refused the production-mode API. |
| Live integration API | Four tests passed against FastAPI, covering roles, signed token expiry, coordinates and QR checks, assignment ownership and transitions, overlapping writes, and report resolution. |
| Empty and populated browser views | Used the compiled release frontend and a freshly migrated database. Checked the Admin dashboard and all five Admin management empty states, Citizen points and reports, and both Worker assignment sections. After fixture creation the Admin counts matched five point records and one deposit. The Citizen view showed the stored points, and the Worker view displayed the stored completed assignment and reset fill. |
| Failures and recovery | Temporary test faults returned HTTP 503 for points, HTML with HTTP 200 for assignments, and an invalid JSON envelope for reports. The affected views reported errors or **Unavailable**. Retry restored the live results. An optional Citizen report with a selected point stayed blocked during lookup failure until the citizen explicitly removed that selection. |
| Staff access | A fresh database contained zero accounts after migration. Interactive production-mode provisioning on an isolated database created one administrator, and the database reported an Argon2id hash. The administrator signed in through FastAPI. The CLI refused a duplicate, a reserved example address, a short production password, and noninteractive password entry. |

## Verification limits

The workspace blocked native PostgreSQL shared-memory startup. Live tests used two separate disposable PGlite PostgreSQL databases over the PostgreSQL wire protocol. A Chromium launch attempted by Playwright was blocked by the workspace. The dashboard and failure checks above were exercised in the Codex browser using the compiled release frontend. The actual production database, deployment configuration, and native PostgreSQL locking behavior remain unverified. This audit makes no production-readiness determination.
