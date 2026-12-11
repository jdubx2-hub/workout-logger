from fastapi.testclient import TestClient

from app import database
from app.main import app


def test_workout_create_edit_and_list(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "test.db")
    database.init_db()
    with TestClient(app) as client:
        created = client.post(
            "/api/v1/workouts",
            json={"activity_type": "Hike", "local_date": "2026-12-07", "distance_m": 12000, "max_elevation_m": 3291.84, "pack_weight_lb": 18},
        )
        assert created.status_code == 201
        workout_id = created.json()["id"]
        assert created.json()["source"] == "manual"
        assert created.json()["max_elevation_m"] == 3291.84

        updated = client.patch(f"/api/v1/workouts/{workout_id}", json={"session_rpe": 6, "max_elevation_m": 3500, "notes": "Good day"})
        assert updated.status_code == 200
        assert updated.json()["session_rpe"] == 6
        assert updated.json()["max_elevation_m"] == 3500

        listed = client.get("/api/v1/workouts")
        assert listed.status_code == 200
        assert listed.json()["count"] == 1
        assert listed.json()["items"][0]["id"] == workout_id


def test_workout_delete(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "delete.db")
    database.init_db()
    with TestClient(app) as client:
        created = client.post(
            "/api/v1/workouts",
            json={"activity_type": "Hike", "local_date": "2026-12-08"},
        )
        assert created.status_code == 201
        workout_id = created.json()["id"]

        response = client.put(
            f"/api/v1/workouts/{workout_id}/response",
            json={"response": "worse", "body_area": "hip", "notes": "Sore"},
        )
        assert response.status_code == 200

        deleted = client.delete(f"/api/v1/workouts/{workout_id}")
        assert deleted.status_code == 204
        assert client.get(f"/api/v1/workouts/{workout_id}").status_code == 404
        assert client.get("/api/v1/workouts").json()["count"] == 0
        assert client.delete(f"/api/v1/workouts/{workout_id}").status_code == 404


def test_checkin_upsert(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "checkin.db")
    database.init_db()
    with TestClient(app) as client:
        response = client.put(
            "/api/v1/check-ins/2026-12-07",
            json={"readiness_score": 4, "context_flags": ["long_drive"], "notes": "A little stiff"},
        )
        assert response.status_code == 200
        assert response.json()["readiness_score"] == 4
        assert response.json()["context_flags"] == ["long_drive"]


def test_oura_import_is_idempotent_and_preserves_user_enrichment(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "oura-import.db")
    database.init_db()
    payload = {
        "items": [
            {
                "source_record_id": "oura-workout-123",
                "activity_type": "Walking",
                "local_date": "2026-12-08",
                "started_at": "2026-12-08T08:00:00-08:00",
                "timezone": "America/Los_Angeles",
                "duration_seconds": 3600,
                "distance_m": 5200,
            }
        ]
    }
    with TestClient(app) as client:
        first = client.post("/api/v1/import/oura/workouts", json=payload)
        assert first.status_code == 200
        assert first.json() == {"created": 1, "updated": 0, "processed": 1}

        workout = client.get("/api/v1/workouts").json()["items"][0]
        workout_id = workout["id"]
        assert workout["source"] == "oura"
        assert workout["source_record_id"] == "oura-workout-123"
        assert workout["distance_m"] == 5200

        enrichment = client.patch(
            f"/api/v1/workouts/{workout_id}",
            json={"pack_weight_lb": 22, "session_rpe": 7, "notes": "Long hike"},
        )
        assert enrichment.status_code == 200

        updated_payload = {
            "items": [
                {
                    **payload["items"][0],
                    "activity_type": "Hiking",
                    "duration_seconds": 3700,
                    "distance_m": None,
                }
            ]
        }
        second = client.post("/api/v1/import/oura/workouts", json=updated_payload)
        assert second.status_code == 200
        assert second.json() == {"created": 0, "updated": 1, "processed": 1}

        refreshed = client.get(f"/api/v1/workouts/{workout_id}").json()
        assert refreshed["activity_type"] == "Hiking"
        assert refreshed["duration_seconds"] == 3700
        assert refreshed["distance_m"] == 5200  # Missing source value does not erase known data.
        assert refreshed["pack_weight_lb"] == 22
        assert refreshed["session_rpe"] == 7
        assert refreshed["notes"] == "Long hike"
        assert client.get("/api/v1/workouts").json()["count"] == 1
