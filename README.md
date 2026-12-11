# Workout Logger

A lightweight, mobile-first personal training log. Workout Logger records what happened during training and makes that history available to other tools, including JMT Planner.

## Current implementation

- Compact inbox showing the 20 most recent workouts.
- Manual workout creation and editing.
- Optional distance, elevation gain, duration, pack weight, RPE, and notes.
- Daily check-in API and next-day physical-response API.
- FastAPI + SQLite backend; React + TypeScript + Vite frontend.
- Whole-history training summary, activity breakdown, date/activity filters, missing-enrichment filter, and compact paginated workout history.

Oura import is implemented for local use. Public deployment still requires authentication, and assessment exports remain deferred.

## Run locally

Requirements: Python 3.10+ and Node.js 20+.

Terminal 1 — backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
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

## Privacy

This repository is for application code and documentation only. Never commit personal workout records, health data, Oura exports, credentials, OAuth tokens, or local database files. Review the applicable Oura API terms before persisting data obtained through its API.
