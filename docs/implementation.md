# Civora integration plan

The repository baseline is `cb4703a`. The FastAPI routers already support citizen registration, JWT sign-in, database-backed role checks, collection points, deposits, collection requests, assignments, and dumping reports. The Admin React application already consumes those APIs, including state changes and error feedback. The worker start and complete handlers already enforce ownership and use row locks. The report API already supports the two requested categories and tracks resolution time.

## Backend gaps

- Collection points lack coordinates and distance queries. Add nullable, paired coordinates with constraints so existing points can still be browsed while their locations are recorded.
- Add citizen verification for printable, non-sensitive point codes and an Admin endpoint to generate the corresponding image.
- Enrich the worker’s own assignment responses with request status and location/capacity data. Retain the existing state transitions and Admin contracts.
- Add trusted operator provisioning for workers and administrators. Preserve citizen-only public registration.
- Retain text reporting and report history with resolution timestamps. The report form needs no file-upload workflow.

## Implementation order

1. Keep one Vite application, shared router, Axios client and auth provider. Nest the existing Admin pages under `/admin`.
2. Build the public page, three role-specific sign-in screens and citizen registration. Redirect using the role returned by `/auth/me`.
3. Create citizen discovery, map, QR and report interfaces, followed by the worker task and navigation interface.
4. Apply the backend additions and coordinate migration, then add coordinate editing and QR printing to Admin.
5. Exercise the integrated application on PostgreSQL and document setup, API changes and test results.

## Homepage visual

The homepage image was generated with the built-in ImageGen tool and saved in [community-collection.jpg](../frontend/public/images/community-collection.jpg).

> Photorealistic editorial photograph for the Civora public waste management platform. In a leafy, well-kept Indian neighborhood courtyard, an olive and deep forest green municipal waste sorting station with two or three purpose-built bins, a resident in casual ivory clothing disposing of a small recyclable item and a sanitation worker in a muted olive work uniform nearby. Full-bleed landscape 4:3 composition, architecture and lush trees give context, soft late-afternoon sunlight and documentary realism, deep olive, warm ivory and soft sage visual accents. The central action and bins must remain clear in a slightly wide crop. No text, letters, watermark or overlaid graphics.
