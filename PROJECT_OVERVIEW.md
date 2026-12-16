# Project Overview

## Purpose

Workout Logger is the source of truth for a personal training history. It captures completed activities, lightweight user-entered context, and daily readiness/physical response. Other applications can consume this information to assess progress against their own goals.

## Product boundaries

- Workout Logger: what happened—activities, workload, effort, readiness, and response.
- JMT Planner: what the user is trying to accomplish—route, itinerary, gear, training objectives, and goal-specific assessment.
- Oura Analyzer: reusable Oura API client and data integration utilities. It is not the Workout Logger backend.\n- Apple Health Bridge: integration documentation and contract tests for Health Auto Export; it is not a native app or backend.

JMT Planner will integrate through Workout Logger's API. It should not couple itself to Workout Logger's database schema.

## First workflow

1. Open the workout inbox.
2. Review up to 20 recent workouts, newest first.
3. Select an imported workout and add relevant details.
4. Save quickly, with incomplete enrichment allowed.
5. Manually create an activity when no imported record exists.

The inbox should be dense and scannable. A workout row should expose concise fields such as date, activity, distance, elevation gain, pack weight, and RPE. Additional detail belongs on the workout detail/edit view.

## MVP scope

- Workout inbox with recent-first ordering and a default limit of 20.
- Workout detail and editing.
- Manual workout creation.
- Source-agnostic imported workout records from Oura and Apple Health.
- User enrichment: pack weight, session RPE (1–10), and notes.
- Optional daily readiness check-in: overall score (1–5), context flags, and notes.
- Optional next-day response: better / unchanged / worse, with optional body area and notes.
- Basic API for downstream consumers.

## Explicit non-goals for the first release

- Sophisticated analytics dashboards.
- Multi-user account management.
- Native HealthKit app or Garmin integration.
- Complex training-plan authoring.
- Microservices or premature infrastructure complexity.

## Design principles

- Logging should take seconds.
- Optional fields should remain optional; an incomplete workout is still worth saving.
- Unknown values are null/absent, not zero.
- Keep source-provided fields separate from user-entered fields.
- Imports must be idempotent.
- Re-imports must never overwrite user-entered enrichment.
- Preserve the local workout date and relevant timezone context; do not silently reinterpret a local date as UTC.
- Keep the domain model independent of Oura-specific payload shapes.

## Technology direction

- React + TypeScript + Vite frontend.
- Python + FastAPI backend.
- SQLite initially, behind a persistence boundary.
- Modular monolith.
- Mobile-first responsive UI; consider PWA support after the core workflow is stable.

## Import integrations\n\nApple Health workouts arrive through Health Auto Export and the token-protected `/api/v1/import/apple-health/workouts` endpoint. The importer retains only workout UUID, activity type, start time/local date, timezone, duration, distance, and elevation gain. Oura-originated Health records are skipped to avoid duplicating the Oura Analyzer import. Route/GPX data and ancillary health measurements are ignored. Maximum elevation is not required for workout enrichment.\n\n## Future direction

Provide a portable assessment export containing training history, goals supplied by the consuming application, workload, effort, readiness, and physical response. This can later support an agent-generated assessment at meaningful training milestones. The export should be explicit, bounded, and easy to inspect (for example JSON plus a human-readable Markdown summary).
