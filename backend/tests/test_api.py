import gzip
import json

from fastapi.testclient import TestClient

from app import database
from app.main import app


def test_workout_create_edit_and_list(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "test.db")
    database.init_db()
    with TestClient(app) as client:
        created = client.post(
            "/api/v1/workouts",
            json={"activity_type": "Hike", "local_date": "2026-12-07", "distance_m": 12000, "pack_weight_lb": 18},
        )
        assert created.status_code == 201
        workout_id = created.json()["id"]
        assert created.json()["source"] == "manual"

        updated = client.patch(f"/api/v1/workouts/{workout_id}", json={"session_rpe": 6, "notes": "Good day"})
        assert updated.status_code == 200
        assert updated.json()["session_rpe"] == 6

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


def test_workout_pagination_filters_and_whole_history_summary(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "summary.db")
    database.init_db()
    with TestClient(app) as client:
        records = [
            {"activity_type": "Hike", "local_date": "2026-12-01", "distance_m": 10000, "pack_weight_lb": 20},
            {"activity_type": "Walking", "local_date": "2026-12-02", "distance_m": 3000, "pack_weight_lb": 10, "session_rpe": 3, "elevation_gain_m": 20},
            {"activity_type": "Cycling", "local_date": "2026-12-03", "distance_m": 20000},
        ]
        for record in records:
            assert client.post("/api/v1/workouts", json=record).status_code == 201

        page = client.get("/api/v1/workouts?limit=2&offset=0")
        assert page.status_code == 200
        assert page.json()["total_count"] == 3
        assert page.json()["count"] == 2
        assert page.json()["items"][0]["activity_type"] == "Cycling"

        second_page = client.get("/api/v1/workouts?limit=2&offset=2")
        assert second_page.json()["total_count"] == 3
        assert second_page.json()["count"] == 1

        hikes = client.get("/api/v1/workouts?activity_type=Hike")
        assert hikes.json()["total_count"] == 1

        needs_details = client.get("/api/v1/workouts?needs_enrichment=true")
        assert needs_details.json()["total_count"] == 1
        assert needs_details.json()["items"][0]["activity_type"] == "Hike"

        summary = client.get("/api/v1/training-summary").json()
        assert summary["total_workouts"] == 3
        assert summary["first_date"] == "2026-12-01"
        assert summary["last_date"] == "2026-12-03"
        assert summary["distance_m"] == 33000
        assert summary["hike_walk"]["total"] == 2
        assert summary["hike_walk"]["needs_enrichment"] == 1
        assert {row["activity_type"]: row["count"] for row in summary["activities"]} == {
            "Cycling": 1, "Walking": 1, "Hike": 1
        }



def test_health_auto_export_import_includes_oura_synced_records_and_is_idempotent(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "health-export.db")
    monkeypatch.setenv("HEALTH_AUTO_EXPORT_TOKEN", "test-secret")
    archive_dir = tmp_path / "raw-archive"
    monkeypatch.setenv("HEALTH_AUTO_EXPORT_ARCHIVE_DIR", str(archive_dir))
    database.init_db()
    payload = {
        "data": {
            "workouts": [
                {
                    "id": "APPLE-WORKOUT-1",
                    "name": "Outdoor Walk",
                    "start": "2026-12-13 09:23:29 -0800",
                    "end": "2026-12-13 10:50:40 -0800",
                    "duration": 5230.772,
                    "distance": {"qty": 4.7616404, "units": "mi"},
                    "elevationUp": {"qty": 989.2388, "units": "ft"},
                    "source": {
                        "name": "Jesse's Apple Watch",
                        "identifier": "com.apple.health.watch",
                    },
                    "activities": [{"activityType": "walking"}],
                    "metadata": {"HKTimeZone": "America/Los_Angeles"},
                    "route": [{"latitude": 34.0, "longitude": -118.0}],
                },
                {
                    "id": "OURA-WORKOUT-1",
                    "name": "Walk",
                    "start": "2026-12-13 15:51:00 -0800",
                    "duration": 2220,
                    "distance": {"qty": 1.4, "units": "mi"},
                    "source": {"name": "Oura", "identifier": "com.ouraring.oura"},
                },
            ]
        }
    }
    headers = {"X-Health-Auto-Export-Token": "test-secret"}
    with TestClient(app) as client:
        unauthorized = client.post("/api/v1/import/apple-health/workouts", json=payload)
        assert unauthorized.status_code == 401

        first = client.post("/api/v1/import/apple-health/workouts", json=payload, headers=headers)
        assert first.status_code == 200
        assert first.json()["created"] == 2
        assert first.json()["updated"] == 0
        assert first.json()["processed"] == 2
        assert first.json()["skipped_invalid"] == 0
        assert first.json()["archived"] is True
        archive_id = first.json()["archive_id"]
        archive_files = list(archive_dir.rglob(f"{archive_id}.json.gz"))
        assert len(archive_files) == 1
        archived_payload = json.loads(gzip.decompress(archive_files[0].read_bytes()))
        assert archived_payload == payload

        imported = client.get("/api/v1/workouts").json()["items"]
        workout = next(item for item in imported if item["source_record_id"] == "APPLE-WORKOUT-1")
        oura_imported = next(item for item in imported if item["source_record_id"] == "OURA-WORKOUT-1")
        workout_id = workout["id"]
        assert workout["source"] == "apple_health"
        assert oura_imported["source"] == "apple_health"
        assert workout["activity_type"] == "Walking"
        assert workout["local_date"] == "2026-12-13"
        assert workout["timezone"] == "America/Los_Angeles"
        assert workout["duration_seconds"] == 5231
        assert abs(workout["distance_m"] - 7663.1) < 1
        assert abs(workout["elevation_gain_m"] - 301.5) < 1
        assert client.get("/api/v1/workouts").json()["total_count"] == 2

        enriched = client.patch(
            f"/api/v1/workouts/{workout_id}",
            json={"pack_weight_lb": 21, "session_rpe": 6, "notes": "Test enrichment"},
        )
        assert enriched.status_code == 200

        second = client.post("/api/v1/import/apple-health/workouts", json=payload, headers=headers)
        assert second.status_code == 200
        assert second.json()["created"] == 0
        assert second.json()["updated"] == 2
        assert second.json()["archive_id"] == archive_id
        assert len(list(archive_dir.rglob(f"{archive_id}.json.gz"))) == 1

        refreshed = client.get(f"/api/v1/workouts/{workout_id}").json()
        assert refreshed["pack_weight_lb"] == 21
        assert refreshed["session_rpe"] == 6
        assert refreshed["notes"] == "Test enrichment"
        assert client.get("/api/v1/workouts").json()["total_count"] == 2


def test_health_auto_export_import_requires_configuration_and_valid_shape(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "health-export-config.db")
    monkeypatch.delenv("HEALTH_AUTO_EXPORT_TOKEN", raising=False)
    database.init_db()
    with TestClient(app) as client:
        disabled = client.post(
            "/api/v1/import/apple-health/workouts",
            json={"data": {"workouts": []}},
            headers={"X-Health-Auto-Export-Token": "anything"},
        )
        assert disabled.status_code == 503

        monkeypatch.setenv("HEALTH_AUTO_EXPORT_TOKEN", "test-secret")
        invalid = client.post(
            "/api/v1/import/apple-health/workouts",
            json={"data": {"not_workouts": []}},
            headers={"X-Health-Auto-Export-Token": "test-secret"},
        )
        assert invalid.status_code == 422


def test_chart_data_daily_weekly_and_date_filters(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "chart.db")
    database.init_db()
    with TestClient(app) as client:
        records = [
            {"activity_type": "Hike", "local_date": "2026-12-07", "distance_m": 1609.344, "elevation_gain_m": 100, "duration_seconds": 3600},
            {"activity_type": "Walking", "local_date": "2026-12-08", "distance_m": 804.672, "elevation_gain_m": 20, "duration_seconds": 1800},
            {"activity_type": "Cycling", "local_date": "2026-12-13", "distance_m": 10000, "duration_seconds": 2400},
        ]
        for record in records:
            assert client.post("/api/v1/workouts", json=record).status_code == 201

        daily = client.get("/api/v1/chart-data?grain=day").json()
        assert len(daily["items"]) == 3
        assert daily["items"][0]["bucket"] == "2026-12-07"

        weekly = client.get("/api/v1/chart-data?grain=week").json()
        buckets = {item["bucket"] for item in weekly["items"]}
        assert buckets == {"2026-12-07"}

        filtered = client.get("/api/v1/chart-data?grain=day&from=2026-12-08&to=2026-12-08").json()
        assert len(filtered["items"]) == 1
        assert filtered["items"][0]["activity_type"] == "Walking"
        assert filtered["first_date"] == "2026-12-08"
        assert client.get("/api/v1/chart-data?grain=month").status_code == 422
