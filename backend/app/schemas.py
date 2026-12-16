from datetime import date
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


class WorkoutCreate(BaseModel):
    activity_type: str = Field(min_length=1, max_length=60)
    local_date: date
    started_at: str | None = None
    timezone: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    distance_m: float | None = Field(default=None, ge=0)
    elevation_gain_m: float | None = Field(default=None, ge=0)
    max_elevation_m: float | None = Field(default=None, ge=0)
    pack_weight_lb: float | None = Field(default=None, ge=0)
    session_rpe: int | None = Field(default=None, ge=1, le=10)
    notes: str | None = None


class WorkoutUpdate(BaseModel):
    activity_type: str | None = Field(default=None, min_length=1, max_length=60)
    local_date: date | None = None
    started_at: str | None = None
    timezone: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    distance_m: float | None = Field(default=None, ge=0)
    elevation_gain_m: float | None = Field(default=None, ge=0)
    max_elevation_m: float | None = Field(default=None, ge=0)
    pack_weight_lb: float | None = Field(default=None, ge=0)
    session_rpe: int | None = Field(default=None, ge=1, le=10)
    notes: str | None = None


class WorkoutResponse(BaseModel):
    response: Literal["better", "unchanged", "worse"] | None = None
    body_area: str | None = None
    notes: str | None = None


class CheckinUpsert(BaseModel):
    readiness_score: int | None = Field(default=None, ge=1, le=5)
    context_flags: list[str] = Field(default_factory=list)
    notes: str | None = None

    @field_validator("context_flags")
    @classmethod
    def validate_flags(cls, value: list[str]) -> list[str]:
        if len(value) > 20 or any(len(flag) > 60 for flag in value):
            raise ValueError("Context flags must be short (max 20 flags, 60 chars each)")
        return value


class OuraWorkoutImport(BaseModel):
    source_record_id: str = Field(min_length=1, max_length=100)
    activity_type: str = Field(min_length=1, max_length=60)
    local_date: date
    duration_seconds: int | None = Field(default=None, ge=0)
    distance_m: float | None = Field(default=None, ge=0)


class OuraWorkoutImportBatch(BaseModel):
    items: list[OuraWorkoutImport] = Field(min_length=1, max_length=500)



class HealthAutoExportPayload(BaseModel):
    data: dict[str, Any]
