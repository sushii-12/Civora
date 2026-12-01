# Civora

Civora connects residents, waste collection workers and administrators in one waste management website. It uses one React and Vite frontend, a FastAPI service and a PostgreSQL database.

| Route | Purpose |
| --- | --- |
| `/` | Public homepage |
| `/login/citizen`, `/login/worker`, `/login/admin` | Role-specific sign-in pages |
| `/register` | Citizen registration |
| `/citizen` | Collection-point search, map, QR verification and issue reporting |
| `/worker` | Assigned collections, capacity estimates, navigation and task status |
| `/admin` | Existing management dashboard, collection points, deposits, requests, assignments and reports |

## Local setup

Use Python 3.11 or newer, Node.js 26.x, and a running PostgreSQL server. Render deployment pins Python 3.14.10. Create a database called `civora_db` and give the configured database user access to it. For a local server where your current user already has permission, run `createdb civora_db`.

From `backend/`:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

On Windows, activate the environment with `.\.venv\Scripts\Activate.ps1` and copy the configuration with `Copy-Item .env.example .env`. Set `$env:CIVORA_ENV = 'development'` before running backend commands.

Set `DATABASE_URL` and `JWT_SECRET_KEY` in the backend `.env`. Set `CIVORA_ENV=development` in the shell that runs Alembic, the provisioning command, and Uvicorn. Use `python -c "import secrets; print(secrets.token_urlsafe(48))"` to generate a signing key. Percent-encode special characters in the database password when building the connection URL.

```sh
export CIVORA_ENV=development
alembic upgrade head
python -m app.provision admin admin@example.org "Civora Administrator"
python -m app.provision worker collector@example.org "Collection Worker"
python -m uvicorn app.main:app --reload
```

The provisioning command prompts for a password and prints the new account ID. Give approved staff their own credentials through your organisation’s administrative process. Use the worker ID in the existing Admin assignment form. Citizens register through the public website.

In a second terminal from `frontend/`:

```sh
npm ci
npm run dev
```

Open [Civora locally](http://127.0.0.1:5173). The [API reference](http://127.0.0.1:8000/docs) and [health endpoint](http://127.0.0.1:8000/health) run on port 8000. Use `VITE_API_BASE_URL=/api npm run build` to type-check and generate a same-origin production frontend in `frontend/dist/`.

## Configure an installation

The backend defaults to production mode and reads its configuration from the process environment. It does not load local dotenv files in production. Set `CIVORA_ENV=production`, `DATABASE_URL`, and a generated `JWT_SECRET_KEY` of at least 32 bytes for HS256 before migration or startup. Use separate database credentials and signing keys for each environment. Test mode requires a dedicated database ending in `_test`, which production mode rejects. [Isolated test setup](docs/testing.md)

- Pass public frontend configuration through the build environment. Release builds ignore dotenv files. Set `VITE_API_BASE_URL` to the API origin or a same-origin reverse proxy prefix such as `/api`. Configure the proxy to remove that prefix before forwarding requests to FastAPI. Keep the signing key and database URL in the backend environment.
- The production API has no default cross-origin allowlist. When the web app and API use different origins, set backend `CORS_ORIGINS` to a JSON list of the web app’s exact HTTPS origins. Serve `index.html` for frontend routes such as `/worker` and `/admin/reports` after matching static assets and API routes.
- Serve the web app over HTTPS for camera and geolocation permissions outside local development. Enter verified latitude and longitude on the Admin collection-point form. Existing records without coordinates remain available in the list and can be updated at any time.
- Use `/health` for process liveness and `/ready` for database readiness.
- Print point signs from **Admin → Collection Points → QR code**. The sign includes the scan image and its manual code. Verification confirms the point is active. Deposits continue to use the existing waste-deposit API and change fill only when that operation succeeds.
- Optionally configure `VITE_CONTACT_EMAIL` to show your authorised support email on the public page. Set `VITE_MAP_TILE_URL` and `VITE_MAP_ATTRIBUTION` to use a different provider. The default uses OpenStreetMap tiles and displays the required attribution. Check your chosen provider’s terms against your expected traffic. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

## Documentation

- [Render, Vercel, and managed PostgreSQL deployment checklist](docs/deployment.md)
- [Repository audit and implementation plan](docs/implementation.md)
- [API contracts and migration](docs/api.md)
- [Test setup and verification results](docs/testing.md)
- [Production data and configuration audit](docs/production-data-audit.md)
