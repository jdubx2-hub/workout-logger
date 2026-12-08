# Backend

## Run locally

From the repository root:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API is available at http://localhost:8000 and interactive docs at http://localhost:8000/docs. The SQLite database defaults to `backend/workouts.db`; set `WORKOUT_LOGGER_DB` to override it.

## Tests

```bash
pytest
```
