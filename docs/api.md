# Civora API contracts

FastAPI serves Swagger UI at `/docs` and OpenAPI JSON at `/openapi.json`. Protected routes use an `Authorization: Bearer <token>` header. The API reads the current role from the user record. Missing, invalid and expired sessions receive HTTP 401. Inactive accounts and role restrictions receive HTTP 403. The frontend preserves a valid session when an action fails a role check.

## Service status

`GET /health` reports process liveness. `GET /ready` checks the configured database and returns HTTP 503 if it is unavailable. Integration test clients require the test-only `X-Civora-Environment: test` header from `/health` before running.

## Authentication

| Method and path | Request and response |
| --- | --- |
| `POST /auth/register` | Accepts `full_name`, `email` and `password`. Returns a citizen profile with HTTP 201 or HTTP 409 if the email is already registered. Any client-supplied role has no effect. |
| `POST /auth/login` | Accepts `email` and `password`. Returns `access_token` and `token_type`. |
| `GET /auth/me` | Returns `id`, `full_name`, `email`, `role`, `is_active` and `created_at`. |

The frontend calls `/auth/me` after login and uses that role for routing. It retains the token through reloads in the same browser tab and clears it on logout or expiry. Provision staff accounts with `python -m app.provision` from a trusted backend shell.

## Collection points and QR

The existing collection point records include `id`, `name`, `address`, `waste_type`, `capacity`, `current_fill_level`, `is_active`, `created_by`, `created_at` and `updated_at`. They now also include nullable `latitude` and `longitude`.

| Method and path | Access and behavior |
| --- | --- |
| `GET /collection-points/` and `GET /collection-points/{point_id}` | Authenticated roles. Admins can see inactive records. Citizens and workers can see active records. |
| `POST /collection-points/` and `PATCH /collection-points/{point_id}` | Admin. Optional decimal coordinates are supplied together. Latitude is within −90 to 90 and longitude within −180 to 180. Send both as `null` to clear a location. Omitting both in a PATCH preserves the location. |
| `GET /collection-points/nearby?latitude=12.9716&longitude=77.5946` | Authenticated roles. Returns the active, mapped records in ascending order by great-circle distance, with an added numeric `distance_km`. The list API also includes active points that are awaiting coordinates. |
| `GET /collection-points/{point_id}/qr` | Admin. Returns an SVG image for the specified point or HTTP 404. |
| `POST /collection-points/verify-qr` | Citizen. Accepts `{"code":"CIVORA-CP-123"}` and returns the verified collection point. Returns HTTP 400 for invalid format, 404 for an unknown point and 409 for an inactive point. Request-schema errors return HTTP 422. |

A printed QR contains only the point reference. Verification leaves deposits and fill unchanged.

## Worker tasks

`GET /worker-assignments/my` returns the authenticated worker’s own assignments. Each row keeps `id`, `collection_request_id`, `worker_id`, `assigned_by` and `assigned_at`. It also contains:

- `collection_request` with `id`, `collection_point_id`, `requested_by`, `status`, `notes`, `requested_at` and `completed_at`.
- `collection_point` with the location, availability and estimated capacity data described above.

`PATCH /worker-assignments/{assignment_id}/start` advances an assigned task to `in_progress`. `PATCH /worker-assignments/{assignment_id}/complete` closes an in-progress task, sets `completed_at` and resets the point’s estimated fill in the same transaction. Both return the enriched assignment. They return HTTP 404 for missing or other workers’ assignments and HTTP 400 for invalid transitions. Availability is managed separately by admins. Existing Admin assignment list and creation responses retain their original fields.

Capacity and estimated fill remain measured in kilograms. Citizen deposits increase estimated fill by the recorded quantity. The worker view calculates the remaining capacity and percentage from the current API values.

## Reports

`POST /dumping-reports/` accepts `report_type`, `description` and optional links to a collection point and request. The supported types are `improper_dumping` and `waste_not_collected`. A missed collection requires an active point. Descriptions are limited to 10–2,000 characters. New reports accept text, with `image_path` omitted or null. Legacy image metadata remains readable in report responses.

`GET /dumping-reports/my` returns the citizen’s reports with category, text, point identifier and name where available, submission time, status and resolution timestamp. Admin review uses the existing report endpoints and status transitions. Repeating a resolved update preserves the original resolution time.

## Migration

Revision `e81936b5576d` adds the nullable coordinate columns and a paired range constraint. It preserves existing point rows and their availability. Backfill coordinates from verified source data after upgrading. Downgrading removes the two new columns and therefore discards any coordinates saved after the upgrade.
