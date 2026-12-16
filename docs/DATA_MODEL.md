# Initial Data Model

This is a domain-level contract, not a commitment to a particular SQL schema. Keep source-specific payloads at the integration boundary.

## Workout

Represents one completed activity.

| Field | Type | Notes |
|---|---|---|
| id | string/UUID | Internal stable identifier |
| activity_type | string | Hiking, running, cycling, gym, snowboard, etc. |
| started_at | datetime | Timestamp with offset when known |
| local_date | date | User-facing local calendar date |
| timezone | string/null | IANA timezone when known |
| duration_seconds | integer/null | Unknown is null, not zero |
| distance_m | number/null | Unknown is null |
| elevation_gain_m | number/null | Total elevation gained |
| legacy max_elevation_m | number/null | Highest elevation reached during the workout |
| source | string | e.g. manual, oura, apple_health |
| source_record_id | string/null | Stable external ID; unique with source when present |
| created_at | datetime | Record creation timestamp |
| updated_at | datetime | Last update timestamp |

A manually created workout has source=manual and no source_record_id. Imported records should have a stable external identifier. Maximum elevation is not part of the active workout model or import contract. The legacy nullable database column may remain during transition, but new API writes do not populate it.

## Workout enrichment

User-entered fields associated with a workout. Keep these logically separate from imported source fields so synchronization cannot overwrite them.

| Field | Type | Notes |
|---|---|---|
| workout_id | UUID | One-to-one relationship with Workout |
| pack_weight_lb | number/null | Especially useful for hikes |
| session_rpe | integer/null | 1–10 |
| notes | string/null | Free-form context |

## Daily check-in

Represents the user's condition on a local calendar day, independent of any one workout.

| Field | Type | Notes |
|---|---|---|
| id | UUID | Stable identifier |
| local_date | date | Unique per user/day in the initial single-user app |
| readiness_score | integer/null | Optional 1–5 overall score |
| context_flags | string[] | e.g. poor sleep, recent strenuous workout, long drive/prolonged sitting, unusual soreness, hip irritation, back irritation, illness/low energy, other |
| notes | string/null | Optional context |
| created_at | datetime | Record creation timestamp |
| updated_at | datetime | Last update timestamp |

## Physical response

Optional next-day or later response associated with a workout. Do not reduce this to a single hip score; context and symptoms may have multiple causes.

| Field | Type | Notes |
|---|---|---|
| id | UUID | Stable identifier |
| workout_id | UUID | Related workout |
| recorded_at | datetime | When the response was recorded |
| response | enum/null | better, unchanged, worse |
| body_area | string/null | e.g. hip, back, other |
| notes | string/null | Optional explanation |

The initial UI may expose one response per workout. The model can support multiple observations later if needed.

## Import and synchronization rules

1. Enforce uniqueness for (source, source_record_id) when the external ID is present.
2. Repeated imports update only source-owned workout fields.
3. Never overwrite user enrichment, daily check-ins, or physical responses during import.
4. Missing source values do not erase known user-entered values.
5. Preserve the source timestamp and offset where available, and derive/store the local calendar date explicitly.
6. Store raw provider payloads only if permitted by the provider's current API terms and only when there is a clear operational need. Do not assume indefinite retention is allowed.

## Units

Use explicit units in API field names where practical (distance_m, elevation_gain_m, pack_weight_lb). Convert for display in the frontend. Never overload a zero value to mean unknown.
