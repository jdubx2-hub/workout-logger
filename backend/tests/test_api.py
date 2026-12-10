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
