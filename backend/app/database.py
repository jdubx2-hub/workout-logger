import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(os.getenv("WORKOUT_LOGGER_DB", Path(__file__).resolve().parents[1] / "workouts.db"))


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


@contextmanager
def connection() -> Iterator[sqlite3.Connection]:
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS workouts (
                id TEXT PRIMARY KEY,
                activity_type TEXT NOT NULL,
                started_at TEXT,
                local_date TEXT NOT NULL,
                timezone TEXT,
                duration_seconds INTEGER,
                distance_m REAL,
                elevation_gain_m REAL,
                max_elevation_m REAL,
                source TEXT NOT NULL DEFAULT 'manual',
                source_record_id TEXT,
                pack_weight_lb REAL,
                session_rpe INTEGER,
                notes TEXT,
                response TEXT,
                response_body_area TEXT,
                response_notes TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(source, source_record_id)
            );

            CREATE TABLE IF NOT EXISTS daily_checkins (
                local_date TEXT PRIMARY KEY,
                readiness_score INTEGER,
                context_flags TEXT NOT NULL DEFAULT '[]',
                notes TEXT,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        # Add the field to existing local databases without losing workout history.
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(workouts)")}
        if "max_elevation_m" not in columns:
            conn.execute("ALTER TABLE workouts ADD COLUMN max_elevation_m REAL")


def row_to_workout(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    return item


def _workout_filters(
    date_from: str | None = None,
    date_to: str | None = None,
    activity_type: str | None = None,
    needs_enrichment: bool = False,
) -> tuple[str, list[Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if date_from:
        clauses.append("local_date >= ?")
        params.append(date_from)
    if date_to:
        clauses.append("local_date <= ?")
        params.append(date_to)
    if activity_type:
        clauses.append("LOWER(activity_type) = LOWER(?)")
        params.append(activity_type)
    if needs_enrichment:
        clauses.append(
            "(LOWER(activity_type) LIKE '%hike%' OR LOWER(activity_type) LIKE '%walk%')"
        )
        clauses.append(
            "(pack_weight_lb IS NULL OR session_rpe IS NULL "
            "OR elevation_gain_m IS NULL)"
        )
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where, params


def list_workouts(
    limit: int = 25,
    offset: int = 0,
    date_from: str | None = None,
    date_to: str | None = None,
    activity_type: str | None = None,
    needs_enrichment: bool = False,
) -> tuple[list[dict[str, Any]], int]:
    where, params = _workout_filters(date_from, date_to, activity_type, needs_enrichment)
    with connection() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS count FROM workouts {where}", params
        ).fetchone()["count"]
        rows = conn.execute(
            f"""SELECT * FROM workouts {where}
                ORDER BY local_date DESC, COALESCE(started_at, '') DESC, created_at DESC
                LIMIT ? OFFSET ?""",
            [*params, limit, offset],
        ).fetchall()
    return [row_to_workout(row) for row in rows], total


def training_summary() -> dict[str, Any]:
    with connection() as conn:
        overall = conn.execute(
            """SELECT COUNT(*) AS total,
                      MIN(local_date) AS first_date,
                      MAX(local_date) AS last_date,
                      COALESCE(SUM(distance_m), 0) AS distance_m,
                      COALESCE(SUM(elevation_gain_m), 0) AS elevation_gain_m
               FROM workouts"""
        ).fetchone()
        activities = conn.execute(
            """SELECT activity_type, COUNT(*) AS count
               FROM workouts GROUP BY activity_type
               ORDER BY count DESC, activity_type COLLATE NOCASE"""
        ).fetchall()
        hike_walk = conn.execute(
            """SELECT COUNT(*) AS total,
                      SUM(CASE WHEN pack_weight_lb IS NULL THEN 1 ELSE 0 END) AS missing_pack,
                      SUM(CASE WHEN session_rpe IS NULL THEN 1 ELSE 0 END) AS missing_rpe,
                      SUM(CASE WHEN elevation_gain_m IS NULL THEN 1 ELSE 0 END) AS missing_gain,
                      SUM(CASE WHEN max_elevation_m IS NULL THEN 1 ELSE 0 END) AS missing_max_elevation,
                      SUM(CASE WHEN pack_weight_lb IS NULL OR session_rpe IS NULL
                                    OR elevation_gain_m IS NULL OR max_elevation_m IS NULL
                               THEN 1 ELSE 0 END) AS needs_enrichment
               FROM workouts
               WHERE LOWER(activity_type) LIKE '%hike%' OR LOWER(activity_type) LIKE '%walk%'"""
        ).fetchone()
        source_counts = conn.execute(
            "SELECT source, COUNT(*) AS count FROM workouts GROUP BY source"
        ).fetchall()
    return {
        "total_workouts": overall["total"],
        "first_date": overall["first_date"],
        "last_date": overall["last_date"],
        "distance_m": overall["distance_m"],
        "elevation_gain_m": overall["elevation_gain_m"],
        "activities": [dict(row) for row in activities],
        "hike_walk": {
            "total": hike_walk["total"] or 0,
            "needs_enrichment": hike_walk["needs_enrichment"] or 0,
            "missing_pack": hike_walk["missing_pack"] or 0,
            "missing_rpe": hike_walk["missing_rpe"] or 0,
            "missing_gain": hike_walk["missing_gain"] or 0,
            "missing_max_elevation": hike_walk["missing_max_elevation"] or 0,
        },
        "sources": {row["source"]: row["count"] for row in source_counts},
    }


def get_workout(workout_id: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute("SELECT * FROM workouts WHERE id = ?", (workout_id,)).fetchone()
    return row_to_workout(row) if row else None


def create_workout(data: dict[str, Any]) -> dict[str, Any]:
    fields = [
        "id", "activity_type", "started_at", "local_date", "timezone", "duration_seconds",
        "distance_m", "elevation_gain_m", "max_elevation_m", "source", "source_record_id", "pack_weight_lb",
        "session_rpe", "notes",
    ]
    values = [data.get(field) for field in fields]
    placeholders = ", ".join("?" for _ in fields)
    with connection() as conn:
        conn.execute(
            f"INSERT INTO workouts ({', '.join(fields)}) VALUES ({placeholders})",
            values,
        )
    result = get_workout(data["id"])
    assert result is not None
    return result


def update_workout(workout_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    allowed = ["activity_type", "started_at", "local_date", "timezone", "duration_seconds",
               "distance_m", "elevation_gain_m", "max_elevation_m", "pack_weight_lb", "session_rpe", "notes"]
    updates = [(key, data[key]) for key in allowed if key in data]
    if not updates:
        return get_workout(workout_id)
    assignments = ", ".join(f"{key} = ?" for key, _ in updates)
    with connection() as conn:
        cursor = conn.execute(
            f"UPDATE workouts SET {assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            [value for _, value in updates] + [workout_id],
        )
        if cursor.rowcount == 0:
            return None
    return get_workout(workout_id)


def delete_workout(workout_id: str) -> bool:
    """Delete a workout and its attached response fields in one record."""
    with connection() as conn:
        cursor = conn.execute("DELETE FROM workouts WHERE id = ?", (workout_id,))
        return cursor.rowcount > 0


def save_response(workout_id: str, data: dict[str, Any]) -> dict[str, Any] | None:
    with connection() as conn:
        cursor = conn.execute(
            """UPDATE workouts
               SET response = ?, response_body_area = ?, response_notes = ?, updated_at = CURRENT_TIMESTAMP
               WHERE id = ?""",
            (data.get("response"), data.get("body_area"), data.get("notes"), workout_id),
        )
        if cursor.rowcount == 0:
            return None
    return get_workout(workout_id)


def get_checkin(local_date: str) -> dict[str, Any] | None:
    with connection() as conn:
        row = conn.execute("SELECT * FROM daily_checkins WHERE local_date = ?", (local_date,)).fetchone()
    if not row:
        return None
    item = dict(row)
    item["context_flags"] = json.loads(item["context_flags"])
    return item


def save_checkin(local_date: str, data: dict[str, Any]) -> dict[str, Any]:
    flags = json.dumps(data.get("context_flags") or [])
    with connection() as conn:
        conn.execute(
            """INSERT INTO daily_checkins (local_date, readiness_score, context_flags, notes)
               VALUES (?, ?, ?, ?)
               ON CONFLICT(local_date) DO UPDATE SET
                 readiness_score = excluded.readiness_score,
                 context_flags = excluded.context_flags,
                 notes = excluded.notes,
                 updated_at = CURRENT_TIMESTAMP""",
            (local_date, data.get("readiness_score"), flags, data.get("notes")),
        )
    result = get_checkin(local_date)
    assert result is not None
    return result


def import_oura_workouts(items: list[dict[str, Any]]) -> dict[str, int]:
    """Upsert minimal Oura workout fields without touching user-entered enrichment."""
    created = 0
    updated = 0
    with connection() as conn:
        for item in items:
            existing = conn.execute(
                "SELECT id FROM workouts WHERE source = 'oura' AND source_record_id = ?",
                (item["source_record_id"],),
            ).fetchone()
            if existing:
                conn.execute(
                    """UPDATE workouts
                       SET activity_type = ?,
                           local_date = ?,
                           started_at = COALESCE(?, started_at),
                           timezone = COALESCE(?, timezone),
                           duration_seconds = COALESCE(?, duration_seconds),
                           distance_m = COALESCE(?, distance_m),
                           updated_at = CURRENT_TIMESTAMP
                       WHERE id = ?""",
                    (
                        item["activity_type"],
                        item["local_date"],
                        item.get("started_at"),
                        item.get("timezone"),
                        item.get("duration_seconds"),
                        item.get("distance_m"),
                        existing["id"],
                    ),
                )
                updated += 1
            else:
                conn.execute(
                    """INSERT INTO workouts (
                           id, activity_type, local_date, started_at, timezone,
                           duration_seconds, distance_m, source, source_record_id
                       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'oura', ?)""",
                    (
                        item["id"],
                        item["activity_type"],
                        item["local_date"],
                        item.get("started_at"),
                        item.get("timezone"),
                        item.get("duration_seconds"),
                        item.get("distance_m"),
                        item["source_record_id"],
                    ),
                )
                created += 1
    return {"created": created, "updated": updated, "processed": created + updated}



def import_health_auto_export_workouts(items: list[dict[str, Any]]) -> dict[str, int]:
    """Idempotently upsert Apple Health summaries without overwriting enrichment."""
    created = 0
    updated = 0
    with connection() as conn:
        for item in items:
            existing = conn.execute(
                "SELECT id FROM workouts WHERE source = 'apple_health' AND source_record_id = ?",
                (item["source_record_id"],),
            ).fetchone()
            if existing:
                conn.execute(
                    """UPDATE workouts
                       SET activity_type = ?,
                           local_date = ?,
                           started_at = COALESCE(?, started_at),
                           timezone = COALESCE(?, timezone),
                           duration_seconds = COALESCE(?, duration_seconds),
                           distance_m = COALESCE(?, distance_m),
                           elevation_gain_m = COALESCE(?, elevation_gain_m),
                           updated_at = CURRENT_TIMESTAMP
                       WHERE id = ?""",
                    (
                        item["activity_type"],
                        item["local_date"],
                        item.get("started_at"),
                        item.get("timezone"),
                        item.get("duration_seconds"),
                        item.get("distance_m"),
                        item.get("elevation_gain_m"),
                        existing["id"],
                    ),
                )
                updated += 1
            else:
                conn.execute(
                    """INSERT INTO workouts (
                           id, activity_type, local_date, started_at, timezone,
                           duration_seconds, distance_m, elevation_gain_m,
                           source, source_record_id
                       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'apple_health', ?)""",
                    (
                        item["id"],
                        item["activity_type"],
                        item["local_date"],
                        item.get("started_at"),
                        item.get("timezone"),
                        item.get("duration_seconds"),
                        item.get("distance_m"),
                        item.get("elevation_gain_m"),
                        item["source_record_id"],
                    ),
                )
                created += 1
    return {"created": created, "updated": updated, "processed": created + updated}
