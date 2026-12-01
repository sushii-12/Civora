# Civora frontend

The public, Citizen, Worker and Admin areas share one Vite app, React Router, Axios API client and authentication provider. See the [project README](../README.md) for backend setup, local development and deployment settings.

```sh
npm ci
npm run dev
VITE_API_BASE_URL=/api npm run build
```

For a local override, copy `.env.example` to `.env.development.local`. For a release build, pass the API address and optional support or map settings in the build process environment. The release API address must be a same-origin path or an explicit HTTPS URL. Browser and API integration tests live in `e2e/` and use the running FastAPI service. [Test setup and verification results](../docs/testing.md)

For Vercel, use the `frontend` project directory and a direct HTTPS API origin. [Deployment checklist](../docs/deployment.md)
