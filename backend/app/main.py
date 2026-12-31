from datetime import date
import os
import secrets
from uuid import uuid4
from typing import Any

from fastapi import FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from . import database
from .schemas import CheckinUpsert, HealthAutoExportPayload, WorkoutCreate, WorkoutResponse, WorkoutUpdate
from .health_auto_export import normalize_health_auto_export
from .raw_archive import archive_health_auto_export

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
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    activity_type: str | None = Query(default=None, min_length=1, max_length=60),
    needs_enrichment: bool = False,
) -> dict:
    items, total = database.list_workouts(
        limit=limit,
        offset=offset,
        date_from=date_from.isoformat() if date_from else None,
        date_to=date_to.isoformat() if date_to else None,
        activity_type=activity_type,
        needs_enrichment=needs_enrichment,
    )
    return {
        "items": items,
        "count": len(items),
        "total_count": total,
        "limit": limit,
        "offset": offset,
    }


@app.get("/api/v1/chart-data")
def chart_data(
    grain: str = Query(default="week", pattern="^(day|week)$"),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
) -> dict:
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="Start date must be on or before end date")
    return database.chart_data(
        date_from=date_from.isoformat() if date_from else None,
        date_to=date_to.isoformat() if date_to else None,
        grain=grain,
    )


@app.get("/api/v1/training-summary")
def training_summary() -> dict:
    """Return whole-history metrics, independent of workout list pagination/filters."""
    return database.training_summary()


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


@app.post("/api/v1/import/apple-health/workouts")
async def import_apple_health_workouts(
    request: Request,
    payload: HealthAutoExportPayload,
    token: str | None = Header(default=None, alias="X-Health-Auto-Export-Token"),
) -> dict[str, Any]:
    """Import minimal Apple Health workout summaries from Health Auto Export."""
    expected_token = os.getenv("HEALTH_AUTO_EXPORT_TOKEN")
    if not expected_token:
        raise HTTPException(
            status_code=503,
            detail="Apple Health import is disabled until HEALTH_AUTO_EXPORT_TOKEN is configured",
        )
    if not token or not secrets.compare_digest(token, expected_token):
        raise HTTPException(status_code=401, detail="Invalid or missing import token")

    # Archive the complete original request before normalization. If normalization
    # or database ingestion later fails, the original export is still retained.
    try:
        archive = archive_health_auto_export(await request.body())
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Unable to archive Apple Health export") from exc

    try:
        items, skipped_invalid = normalize_health_auto_export(
            payload.model_dump(mode="python")
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    for item in items:
        item["id"] = str(uuid4())
    result = database.import_health_auto_export_workouts(items)
    return {
        **result,
        "skipped_invalid": skipped_invalid,
        "archived": True,
        "archive_id": archive["archive_id"],
        "archive_compressed_bytes": archive["compressed_bytes"],
    }
