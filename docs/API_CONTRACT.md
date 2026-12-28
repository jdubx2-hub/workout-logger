# Initial API Contract

The API is the integration boundary for the frontend and downstream applications such as JMT Planner. These routes describe the intended MVP contract; implementation may refine validation and response envelopes while preserving the domain semantics.

## Workouts

### GET /api/v1/workouts

Returns a paginated, recent-first list with a total count for the active filters.

Query parameters:
- limit: integer, default 25, bounded to a sensible maximum.
- offset: zero-based row offset for page navigation.
- from, to: optional inclusive local-date filters.
- activity_type: optional exact activity type.
- needs_enrichment: when true, returns hikes/walks missing pack weight, RPE, elevation gain.

The response includes items, count on this page, total_count matching the filters, limit, and offset. Pagination never limits whole-history metrics.

### GET /api/v1/training-summary

Returns whole-history metrics independent of list pagination and filters: total workouts, first/last dates, summed distance and elevation gain, activity-type counts, source counts, and enrichment completeness for hikes/walks. A hike/walk is flagged as needing enrichment if pack weight, RPE, elevation gain is missing.

### GET /api/v1/workouts/{workout_id}

Returns the workout, user enrichment, and associated physical response.

### POST /api/v1/workouts

Creates a manual workout. Allow partial records; validate only fields that are present.

### PATCH /api/v1/workouts/{workout_id}

Updates user-editable workout enrichment and permitted workout metadata. Imported source-owned fields should not be editable through the enrichment update path.

## Apple Health import

### POST /api/v1/import/apple-health/workouts

Accepts the Health Auto Export JSON v2 object containing `data.workouts`. Requires the `X-Health-Auto-Export-Token` header to match the server-side `HEALTH_AUTO_EXPORT_TOKEN` environment variable. Returns 503 when the integration is not configured and 401 for a missing or invalid token.

Before normalization, the endpoint archives the complete original HTTP request body as gzip-compressed JSON outside the workout database. The default archive location is `backend/data/archive/apple-health/YYYY/MM/DD/`; `HEALTH_AUTO_EXPORT_ARCHIVE_DIR` overrides it. Files are named by SHA-256 of the original request bytes, making identical retries idempotent. The response includes `archived`, `archive_id`, and `archive_compressed_bytes`. If archiving fails, the endpoint returns 503 and does not proceed with workout ingestion. The importer stores only source UUID, activity type, start timestamp, local date, timezone, duration, distance, and elevation gain. It records source as `apple_health`, includes Oura-originated records, ignores route/GPX and ancillary health measurements, and upserts idempotently without overwriting user enrichment. Maximum elevation is not imported or required.

## Daily check-ins

### GET /api/v1/check-ins

Returns check-ins, optionally filtered by local date range.

### PUT /api/v1/check-ins/{local_date}

Creates or replaces the check-in for a local calendar date. Fields are optional: readiness score (1–5), context flags, and notes.

## Physical response

### PUT /api/v1/workouts/{workout_id}/response

Creates or updates the user's response observation for a workout: better, unchanged, or worse, with optional body area and notes.

## Summaries and export

### GET /api/v1/training-summary

A lightweight summary for downstream use. Exact metrics should be added only when their definitions are clear and useful.

### GET /api/v1/export/assessment

Future endpoint. Produces a bounded, portable assessment package containing workout history, enrichment, daily check-ins, and physical responses. Goal definitions should be supplied by the consuming application (e.g. JMT Planner), rather than making Workout Logger own another app's goals.

## API conventions

- JSON request and response bodies.
- ISO 8601 timestamps with offsets where applicable.
- Explicit local calendar dates (YYYY-MM-DD) for date-based workflows.
- Metric units in stored/API source fields (distance_m, elevation_gain_m); user-facing units can be converted by the client.
- Unknown values are null, not zero.
- Use stable internal workout IDs; expose source and source record ID for traceability without coupling consumers to provider payloads.
- Return clear validation errors and standard HTTP status codes.
