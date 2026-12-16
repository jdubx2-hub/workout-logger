"""Normalize the minimal workout fields from Health Auto Export JSON.

Only summary fields are read. Route/GPX, heart-rate, energy, and other health
measurements are intentionally ignored.
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any


_DISTANCE_TO_METERS = {
    "m": 1.0,
    "meter": 1.0,
    "meters": 1.0,
    "km": 1000.0,
    "kilometer": 1000.0,
    "kilometers": 1000.0,
    "mi": 1609.344,
    "mile": 1609.344,
    "miles": 1609.344,
}
_ELEVATION_TO_METERS = {
    "m": 1.0,
    "meter": 1.0,
    "meters": 1.0,
    "ft": 0.3048,
    "foot": 0.3048,
    "feet": 0.3048,
}


def _quantity(value: Any, factors: dict[str, float]) -> float | None:
    if not isinstance(value, dict):
        return None
    try:
        quantity = float(value["qty"])
        unit = str(value["units"]).strip().lower()
        factor = factors[unit]
    except (KeyError, TypeError, ValueError):
        return None
    if quantity < 0:
        return None
    return quantity * factor


def _activity_type(workout: dict[str, Any]) -> str:
    activities = workout.get("activities")
    raw = None
    if isinstance(activities, list) and activities and isinstance(activities[0], dict):
        raw = activities[0].get("activityType")
    if not raw:
        raw = workout.get("name") or "Other"
    value = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", str(raw))
    value = value.replace("_", " ").replace("-", " ").strip()
    return " ".join(part.capitalize() for part in value.split()) or "Other"


def normalize_health_auto_export(payload: dict[str, Any]) -> tuple[list[dict[str, Any]], int, int]:
    """Return (normalized workouts, skipped Oura records, skipped invalid records)."""
    data = payload.get("data")
    workouts = data.get("workouts") if isinstance(data, dict) else None
    if not isinstance(workouts, list):
        raise ValueError("Expected Health Auto Export JSON with data.workouts array")

    normalized: list[dict[str, Any]] = []
    skipped_oura = 0
    skipped_invalid = 0

    for workout in workouts:
        if not isinstance(workout, dict):
            skipped_invalid += 1
            continue

        source = workout.get("source") if isinstance(workout.get("source"), dict) else {}
        source_name = str(source.get("name") or "").strip().lower()
        source_identifier = str(source.get("identifier") or "").strip().lower()
        if source_name == "oura" or "com.ouraring.oura" in source_identifier:
            skipped_oura += 1
            continue

        record_id = workout.get("id")
        start = workout.get("start")
        if not record_id or not start:
            skipped_invalid += 1
            continue
        try:
            started = datetime.fromisoformat(str(start))
        except ValueError:
            skipped_invalid += 1
            continue

        metadata = workout.get("metadata")
        metadata = metadata if isinstance(metadata, dict) else {}
        duration = workout.get("duration")
        try:
            duration_seconds = max(0, round(float(duration))) if duration is not None else None
        except (TypeError, ValueError):
            duration_seconds = None

        normalized.append({
            "source_record_id": str(record_id),
            "activity_type": _activity_type(workout),
            "local_date": started.date().isoformat(),
            "started_at": started.isoformat(),
            "timezone": metadata.get("HKTimeZone"),
            "duration_seconds": duration_seconds,
            "distance_m": _quantity(workout.get("distance"), _DISTANCE_TO_METERS),
            "elevation_gain_m": _quantity(workout.get("elevationUp"), _ELEVATION_TO_METERS),
        })

    return normalized, skipped_oura, skipped_invalid
