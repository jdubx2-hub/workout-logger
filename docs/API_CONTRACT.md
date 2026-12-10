# Initial API Contract

The API is the integration boundary for the frontend and downstream applications such as JMT Planner. These routes describe the intended MVP contract; implementation may refine validation and response envelopes while preserving the domain semantics.

## Workouts

### GET /api/v1/workouts

Returns a paginated, recent-first list.

Query parameters:
- limit: integer, default 20, bounded to a sensible maximum.
- before: optional cursor or timestamp for pagination.
- from, to: optional local-date filters (inclusive).

Each list item should include enough information for a compact inbox: id, local date, activity type, distance, elevation gain, maximum elevation, pack weight, and RPE.

### GET /api/v1/workouts/{workout_id}

Returns the workout, user enrichment, and associated physical response.

### POST /api/v1/workouts

Creates a manual workout. Allow partial records; validate only fields that are present.

### PATCH /api/v1/workouts/{workout_id}

Updates user-editable workout enrichment and permitted workout metadata. Imported source-owned fields should not be editable through the enrichment update path.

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
- Metric units in stored/API source fields (distance_m, elevation_gain_m, max_elevation_m); user-facing units can be converted by the client.
- Unknown values are null, not zero.
- Use stable internal workout IDs; expose source and source record ID for traceability without coupling consumers to provider payloads.
- Return clear validation errors and standard HTTP status codes.
