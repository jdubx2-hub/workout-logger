from datetime import date
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware

from . import database
from .schemas import CheckinUpsert, OuraWorkoutImportBatch, WorkoutCreate, WorkoutResponse, WorkoutUpdate

app = FastAPI(title="Workout Logger API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", 
        "http://127.0.0.1:5173",
        "http://localhost:5174", 
        "http://127.0.0.1:5174"
        ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    database.init_db()


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/v1/workouts")
def workouts(
    limit: int = Query(default=20, ge=1, le=100),
    before: date | None = None,
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
) -> dict:
    items = database.list_workouts(
        limit=limit,
        before=before.isoformat() if before else None,
        date_from=date_from.isoformat() if date_from else None,
        date_to=date_to.isoformat() if date_to else None,
    )
    return {"items": items, "count": len(items), "limit": limit}


@app.get("/api/v1/workouts/{workout_id}")
def workout_detail(workout_id: str) -> dict:
    item = database.get_workout(workout_id)
    if not item:
        raise HTTPException(status_code=404, detail="Workout not found")
    return item


@app.post("/api/v1/workouts", status_code=201)
def create_workout(payload: WorkoutCreate) -> dict:
    data = payload.model_dump(mode="json")
    data.update({"id": str(uuid4()), "source": "manual", "source_record_id": None})
    return database.create_workout(data)


@app.patch("/api/v1/workouts/{workout_id}")
def patch_workout(workout_id: str, payload: WorkoutUpdate) -> dict:
    data = payload.model_dump(exclude_unset=True, mode="json")
    item = database.update_workout(workout_id, data)
    if not item:
        raise HTTPException(status_code=404, detail="Workout not found")
    return item


@app.delete("/api/v1/workouts/{workout_id}", status_code=204)
def delete_workout(workout_id: str) -> Response:
    if not database.delete_workout(workout_id):
        raise HTTPException(status_code=404, detail="Workout not found")
    return Response(status_code=204)


@app.put("/api/v1/workouts/{workout_id}/response")
def put_response(workout_id: str, payload: WorkoutResponse) -> dict:
    item = database.save_response(workout_id, payload.model_dump())
    if not item:
        raise HTTPException(status_code=404, detail="Workout not found")
    return item


@app.get("/api/v1/check-ins/{local_date}")
def read_checkin(local_date: date) -> dict:
    item = database.get_checkin(local_date.isoformat())
    if not item:
        raise HTTPException(status_code=404, detail="Check-in not found")
    return item


@app.put("/api/v1/check-ins/{local_date}")
def put_checkin(local_date: date, payload: CheckinUpsert) -> dict:
    return database.save_checkin(local_date.isoformat(), payload.model_dump())


@app.get("/api/v1/check-ins")
def checkins(date_from: date | None = Query(default=None, alias="from"), date_to: date | None = Query(default=None, alias="to")) -> dict:
    # Keep the first release's query surface simple; this endpoint can grow pagination later.
    from .database import connection
    clauses = []
    params = []
    if date_from:
        clauses.append("local_date >= ?")
        params.append(date_from.isoformat())
    if date_to:
        clauses.append("local_date <= ?")
        params.append(date_to.isoformat())
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    import json
    with connection() as conn:
        rows = conn.execute(f"SELECT * FROM daily_checkins {where} ORDER BY local_date DESC", params).fetchall()
    items = [dict(row) for row in rows]
    for item in items:
        item["context_flags"] = json.loads(item["context_flags"])
    return {"items": items, "count": len(items)}


@app.post("/api/v1/import/oura/workouts")
def import_oura_workouts(payload: OuraWorkoutImportBatch) -> dict[str, int]:
    """Import only normalized Oura workout essentials; raw provider records are not stored."""
    items = []
    for workout in payload.items:
        item = workout.model_dump(mode="json")
        item.update({"id": str(uuid4())})
        items.append(item)
    return database.import_oura_workouts(items)
