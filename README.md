# Workout Logger

A lightweight, mobile-first personal training log. Workout Logger records what happened during training and makes that history available to other tools, including JMT Planner.

## Current implementation

- Compact inbox showing the 20 most recent workouts.
- Manual workout creation and editing.
- Optional distance, elevation gain, duration, pack weight, RPE, and notes.
- Daily check-in API and next-day physical-response API.
- FastAPI + SQLite backend; React + TypeScript + Vite frontend.
- Whole-history training summary, activity breakdown, date/activity filters, missing-enrichment filter, and compact paginated workout history.
- Idempotent Oura workout import.
- Token-protected Health Auto Export import for minimal Apple Health workout summaries.

## Import sources

- **Apple Health / Health Auto Export:** hikes, swims, and other Apple Watch activities. The importer retains workout UUID, activity type, start time/local date, timezone, duration, distance, and elevation gain when available. Oura-originated records are skipped.
- **Oura Analyzer:** daily walks, strength training, snowboarding, and other Oura-sourced activities.

The Apple Health importer intentionally ignores route/GPX coordinates and ancillary health measurements. Maximum elevation is not required.

Set `HEALTH_AUTO_EXPORT_TOKEN` on the backend to enable the Apple Health import endpoint. Configure Health Auto Export to POST JSON to `/api/v1/import/apple-health/workouts` with the same value in the `X-Health-Auto-Export-Token` header. The endpoint returns 503 until the environment variable is configured and 401 for an invalid token.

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

This repository is for application code and documentation only. Never commit personal workout records, health data, Oura or Apple Health exports, credentials, OAuth tokens, or local database files. Review applicable provider terms before persisting data obtained through external services.
