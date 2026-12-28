# Workout Logger

A lightweight, mobile-first personal training log. Workout Logger records what happened during training and makes that history available to other tools, including JMT Planner.

## Current implementation

- Compact inbox showing the 20 most recent workouts.
- Manual workout creation and editing.
- Optional distance, elevation gain, duration, pack weight, RPE, and notes.
- Daily check-in API and next-day physical-response API.
- FastAPI + SQLite backend; React + TypeScript + Vite frontend.
- Whole-history training summary, activity breakdown, date/activity filters, missing-enrichment filter, and compact paginated workout history.
- Token-protected Health Auto Export import for minimal Apple Health workout summaries.
- Automatic, content-addressed gzip archive of each complete original export, stored separately from the workout database.

## Import sources

- **Apple Health / Health Auto Export:** workouts available in Apple Health, including Apple Watch and Oura-synced activities. The importer retains workout UUID, activity type, start time/local date, timezone, duration, distance, and elevation gain when available. Workouts originally recorded by Oura and synchronized into Apple Health are included.

The Apple Health importer intentionally ignores route/GPX coordinates and ancillary health measurements. Maximum elevation is not required.

Set `HEALTH_AUTO_EXPORT_TOKEN` on the backend to enable the Apple Health import endpoint. Every authenticated request is archived in full before workout normalization. Archives are stored as gzip-compressed JSON under `backend/data/archive/apple-health/YYYY/MM/DD/` by default. Set `HEALTH_AUTO_EXPORT_ARCHIVE_DIR` to choose another location (recommended on a server: a dedicated persistent directory outside the application checkout). Files are content-addressed by SHA-256, so byte-identical retries do not create duplicate archive files. Directories are restricted to owner access and files to owner read/write access on POSIX systems. Back up this archive separately from the SQLite database. Configure Health Auto Export to POST JSON to `/api/v1/import/apple-health/workouts` with the same value in the `X-Health-Auto-Export-Token` header. The endpoint returns 503 until the environment variable is configured and 401 for an invalid token.

Public deployment still requires authentication for the rest of the API; do not expose the app publicly until that is addressed.

## Run locally

Requirements: Python 3.10+ and Node.js 20+.

Terminal 1 — backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export HEALTH_AUTO_EXPORT_TOKEN='replace-with-a-long-random-secret'
# Optional: choose a persistent directory outside the code checkout
export HEALTH_AUTO_EXPORT_ARCHIVE_DIR='/var/lib/workout-logger/archive/apple-health'
uvicorn app.main:app --reload
```

Terminal 2 — frontend:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API docs are at http://localhost:8000/docs.

The SQLite database is created automatically at `backend/workouts.db`. Set `WORKOUT_LOGGER_DB` to use another location. Local database files are ignored by Git.

## Tests

```bash
cd backend
pytest
```

## Project docs

- [Project overview](PROJECT_OVERVIEW.md)
- [Data model](docs/DATA_MODEL.md)
- [API contract](docs/API_CONTRACT.md)
- [Apple Health integration notes](https://github.com/jdubx2-hub/apple-health-bridge)

## Privacy

This repository is for application code and documentation only. Never commit personal workout records, health data, Apple Health exports, credentials, OAuth tokens, or local database files. Review applicable provider terms before persisting data obtained through external services.
