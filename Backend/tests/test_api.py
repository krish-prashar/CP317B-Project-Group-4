"""API tests for the Sprint 2 stories, run against a throwaway SQLite database.

Data Validation:   impossible readings rejected, out-of-range readings saved + flagged.
Historical Trends: /measurements filtered by metric and date range.
"""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main
from database import Base, get_db


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(bind=engine)
    TestSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[get_db] = override_db
    # Skip the lifespan hook so the real healthtrack.db is never touched.
    c = TestClient(main.app)
    res = c.post("/register", json={"email": "nurse@stmarys.example", "username": "nurse.amy", "password": "secret123"})
    c.headers["Authorization"] = "Bearer " + res.json()["access_token"]
    yield c
    main.app.dependency_overrides.clear()


def iso(days_ago: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()


def add(client, metric, value, unit, days_ago=0):
    return client.post(
        "/measurements",
        json={"metric": metric, "value": value, "unit": unit, "timestamp": iso(days_ago)},
    )


# ---------- Data Validation ----------
def test_normal_reading_saved_without_flag(client):
    res = add(client, "heart_rate", 72, "bpm")
    assert res.status_code == 201
    assert res.json()["flag_reason"] is None


def test_out_of_range_reading_saved_with_flag(client):
    res = add(client, "heart_rate", 135, "bpm")
    assert res.status_code == 201
    assert res.json()["flag_reason"].startswith("Above normal range")
    # The flag is stored, so history shows it too.
    history = client.get("/measurements").json()
    assert history[0]["flag_reason"] is not None


def test_impossible_reading_rejected_and_not_saved(client):
    res = add(client, "heart_rate", 720, "bpm")
    assert res.status_code == 422
    assert "not possible" in res.json()["detail"]
    assert client.get("/measurements").json() == []


def test_wrong_unit_rejected(client):
    res = add(client, "weight", 70, "bpm")
    assert res.status_code == 422
    assert "not a valid unit" in res.json()["detail"]


@pytest.mark.parametrize("body", [
    {"metric": "heart_rate", "unit": "bpm"},                    # missing value
    {"metric": "heart_rate", "value": None, "unit": "bpm"},     # null value
    {"metric": "heart_rate", "value": 70, "unit": ""},          # empty unit
    {"metric": "", "value": 70, "unit": "bpm"},                 # empty metric
])
def test_missing_or_null_fields_rejected(client, body):
    assert client.post("/measurements", json=body).status_code == 422


def test_future_timestamp_rejected(client):
    future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    res = client.post("/measurements", json={"metric": "heart_rate", "value": 70, "unit": "bpm", "timestamp": future})
    assert res.status_code == 422


def test_device_sync_flags_and_counts(client):
    readings = [
        {"metric": "heart_rate", "value": 66, "unit": "bpm"},
        {"metric": "oxygen_saturation", "value": 89, "unit": "%"},
    ]
    res = client.post("/measurements/sync-device", json=readings)
    assert res.status_code == 201
    assert res.json()["synced"] == 2
    assert res.json()["flagged"] == 1


def test_device_sync_with_impossible_reading_saves_nothing(client):
    readings = [
        {"metric": "heart_rate", "value": 66, "unit": "bpm"},
        {"metric": "weight", "value": 7800, "unit": "kg"},
    ]
    res = client.post("/measurements/sync-device", json=readings)
    assert res.status_code == 422
    assert "Reading 2" in res.json()["detail"]
    assert client.get("/measurements").json() == []


def test_flagged_filter(client):
    add(client, "heart_rate", 70, "bpm")
    add(client, "heart_rate", 150, "bpm")
    flagged = client.get("/measurements", params={"flagged": "true"}).json()
    assert [m["value"] for m in flagged] == [150]


def test_rules_endpoint_is_public(client):
    del client.headers["Authorization"]
    res = client.get("/metrics/rules")
    assert res.status_code == 200
    assert "bpm" in res.json()["heart_rate"]["units"]


# ---------- Historical Trends ----------
def test_date_range_returns_only_readings_in_range(client):
    for days_ago, value in [(40, 80.0), (20, 79.0), (10, 78.5), (2, 78.0)]:
        add(client, "weight", value, "kg", days_ago)
    add(client, "heart_rate", 70, "bpm", 5)

    res = client.get("/measurements", params={"metric": "weight", "start": iso(30), "end": iso(0)})
    assert res.status_code == 200
    assert [m["value"] for m in res.json()] == [78.0, 78.5, 79.0]  # newest first


def test_date_range_with_no_data_returns_empty_list(client):
    add(client, "weight", 78, "kg", 100)
    res = client.get("/measurements", params={"metric": "weight", "start": iso(7), "end": iso(0)})
    assert res.status_code == 200
    assert res.json() == []


# ---------- CHART-1: chart by metric and date range ----------
def test_several_metrics_can_be_requested_together(client):
    add(client, "weight", 78, "kg", 3)
    add(client, "heart_rate", 70, "bpm", 2)
    add(client, "body_fat", 18.5, "%", 1)

    res = client.get("/measurements", params=[("metric", "weight"), ("metric", "Heart_Rate "),
                                              ("start", iso(7)), ("end", iso(0))])
    assert res.status_code == 200
    assert [m["metric"] for m in res.json()] == ["heart_rate", "weight"]  # body fat not asked for


def test_single_metric_filter_still_works(client):
    add(client, "weight", 78, "kg", 1)
    add(client, "heart_rate", 70, "bpm", 1)
    res = client.get("/measurements", params={"metric": "weight"})
    assert [m["metric"] for m in res.json()] == ["weight"]


def test_start_after_end_rejected(client):
    res = client.get("/measurements", params={"start": iso(0), "end": iso(7)})
    assert res.status_code == 422


def test_other_users_data_not_visible(client):
    add(client, "weight", 78, "kg", 1)
    other = client.post("/register", json={"email": "doctor@stmarys.example", "username": "dr_lee", "password": "secret456"}).json()
    res = client.get("/measurements", headers={"Authorization": "Bearer " + other["access_token"]},
                     params={"start": iso(30)})
    assert res.json() == []


# ---------- Sign-up / sign-in: email or username ----------
def test_sign_in_with_email_is_case_insensitive(client):
    del client.headers["Authorization"]
    res = client.post("/login", json={"identifier": "Nurse@StMarys.example", "password": "secret123"})
    assert res.status_code == 200
    assert res.json()["user"]["username"] == "nurse.amy"


def test_sign_in_with_username_is_case_insensitive(client):
    del client.headers["Authorization"]
    res = client.post("/login", json={"identifier": " Nurse.Amy ", "password": "secret123"})
    assert res.status_code == 200
    assert res.json()["user"]["email"] == "nurse@stmarys.example"


def test_email_and_username_field_names_accepted_on_login(client):
    del client.headers["Authorization"]
    assert client.post("/login", json={"email": "nurse@stmarys.example", "password": "secret123"}).status_code == 200
    assert client.post("/login", json={"username": "nurse.amy", "password": "secret123"}).status_code == 200


def test_wrong_password_or_unknown_identifier_rejected(client):
    del client.headers["Authorization"]
    assert client.post("/login", json={"identifier": "nurse.amy", "password": "wrong1234"}).status_code == 401
    assert client.post("/login", json={"identifier": "nobody", "password": "secret123"}).status_code == 401
    assert client.post("/login", json={"identifier": "nobody@stmarys.example", "password": "secret123"}).status_code == 401


def test_register_requires_username(client):
    res = client.post("/register", json={"email": "new@example.com", "password": "secret123"})
    assert res.status_code == 422


def test_register_stores_username_lower_case(client):
    res = client.post("/register", json={"email": "new@example.com", "username": "John.Smith", "password": "secret123"})
    assert res.status_code == 201
    assert res.json()["user"]["username"] == "john.smith"


@pytest.mark.parametrize("bad", ["ab", "has space", "x" * 33, "bad!name", "me@home", ".dotfirst"])
def test_register_rejects_malformed_username(client, bad):
    res = client.post("/register", json={"email": "new@example.com", "username": bad, "password": "secret123"})
    assert res.status_code == 422


def test_register_rejects_duplicate_username(client):
    res = client.post("/register", json={"email": "other@example.com", "username": "NURSE.AMY", "password": "secret123"})
    assert res.status_code == 409
    assert "Username" in res.json()["detail"]


def test_register_rejects_duplicate_email(client):
    res = client.post("/register", json={"email": "nurse@stmarys.example", "username": "someone", "password": "secret123"})
    assert res.status_code == 409
    assert "Email" in res.json()["detail"]


def test_any_email_domain_can_register(client):
    res = client.post("/register", json={"email": "someone@gmail.com", "username": "someone", "password": "secret123"})
    assert res.status_code == 201


# ---------- Insights ----------
def test_insights_require_login(client):
    del client.headers["Authorization"]
    assert client.get("/insights").status_code == 401


def test_insights_with_no_readings_ask_for_more_data(client):
    res = client.get("/insights")
    assert res.status_code == 200
    assert [i["key"] for i in res.json()] == ["insight.needData", "insight.profile.missing"]


def test_insights_report_bmi_and_blood_pressure(client):
    add(client, "bmi", 24.0, "kg/m²")
    for d in range(3):
        add(client, "blood_pressure_systolic", 145, "mmHg", days_ago=d)
        add(client, "blood_pressure_diastolic", 92, "mmHg", days_ago=d)
    found = {i["type"]: i for i in client.get("/insights").json()}
    assert found["bmi"]["key"] == "insight.bmi.healthy"
    assert found["blood_pressure"]["severity"] == "doctor"
    assert client.get("/insights").json()[0]["type"] == "blood_pressure"   # most important first


# ---------- Profile ----------
def test_profile_starts_empty_and_can_be_saved(client):
    assert client.get("/profile").json() == {"height_cm": None, "age": None, "sex": None}
    res = client.put("/profile", json={"height_cm": 178, "age": 35, "sex": "male"})
    assert res.status_code == 200
    assert res.json() == {"height_cm": 178, "age": 35, "sex": "male"}
    assert client.get("/profile").json()["age"] == 35


@pytest.mark.parametrize("bad", [{"height_cm": 20}, {"height_cm": 400}, {"age": 0}, {"age": 150}, {"sex": "other"}])
def test_profile_rejects_impossible_values(client, bad):
    assert client.put("/profile", json=bad).status_code == 422


def test_profile_personalises_insights(client):
    add(client, "weight", 85, "kg")
    assert "profile" in {i["type"] for i in client.get("/insights").json()}        # asks for a profile first
    client.put("/profile", json={"height_cm": 178, "age": 35, "sex": "male"})
    found = {i["type"]: i for i in client.get("/insights").json()}
    assert "profile" not in found
    assert found["healthy_weight"]["key"] == "insight.healthyWeight.above"
    assert found["calories"]["key"] == "insight.calories.lose"


# ---------- Connected devices: Withings (Withings itself is faked; no network) ----------
from urllib.parse import parse_qs, urlparse

from providers import withings as withings_api

WITHINGS_CB = "https://api.example/withings/callback"


@pytest.fixture()
def withings_on(monkeypatch):
    """Pretend the server has Withings credentials, and fake every call to Withings."""
    monkeypatch.setattr(main, "WITHINGS_CLIENT_ID", "client-1")
    monkeypatch.setattr(main, "WITHINGS_CLIENT_SECRET", "secret-1")
    monkeypatch.setattr(main, "WITHINGS_REDIRECT_URI", WITHINGS_CB)
    monkeypatch.setattr(main, "DEVICE_SYNC_COOLDOWN", timedelta(0))
    calls = {"exchange": 0, "refresh": 0, "fetch": []}

    def exchange(client_id, secret, code, redirect_uri):
        calls["exchange"] += 1
        assert (client_id, secret, redirect_uri) == ("client-1", "secret-1", WITHINGS_CB)
        return {"access_token": "acc-1", "refresh_token": "ref-1", "expires_in": 10800, "userid": "w-42"}

    def refresh(client_id, secret, refresh_token):
        calls["refresh"] += 1
        return {"access_token": "acc-2", "refresh_token": "ref-2", "expires_in": 10800, "userid": "w-42"}

    ts = int((datetime.now(timezone.utc) - timedelta(days=1)).timestamp())
    groups = [
        {"grpid": 501, "date": ts, "category": 1, "measures": [
            {"type": 1, "value": 7840, "unit": -2}, {"type": 6, "value": 1830, "unit": -2}]},
        {"grpid": 502, "date": ts + 60, "category": 1, "measures": [
            {"type": 10, "value": 150, "unit": 0}, {"type": 9, "value": 78, "unit": 0}]},
        {"grpid": 503, "date": ts + 120, "category": 1, "measures": [{"type": 4, "value": 1780, "unit": -3}]},
    ]

    def fetch(access_token, lastupdate):
        calls["fetch"].append((access_token, lastupdate))
        return groups, 1_900_000_000

    monkeypatch.setattr(withings_api, "exchange_code", exchange)
    monkeypatch.setattr(withings_api, "refresh_tokens", refresh)
    monkeypatch.setattr(withings_api, "fetch_measure_groups", fetch)
    return calls


def connect(client, demo=False):
    """Run the whole sign-in: get the link, then come back to the callback as Withings would."""
    res = client.get("/devices/withings/connect", params={"return_to": "http://localhost:5500", "demo": demo})
    assert res.status_code == 200
    q = {k: v[0] for k, v in parse_qs(urlparse(res.json()["url"]).query).items()}
    cb = client.get("/withings/callback", params={"code": "one-time", "state": q["state"]}, follow_redirects=False)
    return q, cb


def test_withings_not_configured_is_reported(client, monkeypatch):
    monkeypatch.setattr(main, "WITHINGS_CLIENT_ID", "")    # ignore any real settings on this machine
    assert client.get("/devices").json()[0] == {
        "provider": "withings", "configured": False, "connected": False, "connected_at": None, "last_sync_at": None}
    assert client.get("/devices/withings/connect").status_code == 503


def test_callback_without_params_answers_200_for_the_withings_url_check(client):
    assert client.get("/withings/callback").status_code == 200


def test_connect_link_and_callback_save_encrypted_tokens(client, withings_on):
    q, cb = connect(client, demo=True)
    assert q["client_id"] == "client-1" and q["redirect_uri"] == WITHINGS_CB
    assert q["scope"] == "user.metrics" and q["mode"] == "demo"
    assert cb.status_code == 303 and cb.headers["location"] == "http://localhost:5500/?withings=connected"
    assert withings_on["exchange"] == 1
    status_now = client.get("/devices").json()[0]
    assert status_now["configured"] and status_now["connected"]
    # tokens are not stored in plain text
    db = next(main.app.dependency_overrides[get_db]())
    stored = db.query(main.models.DeviceConnection).one()
    assert "acc-1" not in stored.access_token and "ref-1" not in stored.refresh_token


def test_callback_rejects_forged_state(client, withings_on):
    res = client.get("/withings/callback", params={"code": "x", "state": "forged"}, follow_redirects=False)
    assert res.status_code == 400
    assert withings_on["exchange"] == 0


def test_connect_rejects_unknown_return_address(client, withings_on):
    res = client.get("/devices/withings/connect", params={"return_to": "https://evil.example"})
    assert res.status_code == 400


def test_user_cancelling_on_withings_returns_denied(client, withings_on):
    res = client.get("/devices/withings/connect", params={"return_to": "http://localhost:5500"})
    state = parse_qs(urlparse(res.json()["url"]).query)["state"][0]
    cb = client.get("/withings/callback", params={"error": "access_denied", "state": state}, follow_redirects=False)
    assert cb.headers["location"].endswith("?withings=denied")


def test_sync_imports_readings_then_skips_them_next_time(client, withings_on):
    connect(client)
    first = client.post("/devices/withings/sync")
    assert first.status_code == 200
    body = first.json()
    # weight, body fat, systolic (150 -> flagged), diastolic, plus BMI from the scale's height
    assert body["synced"] == 5 and body["flagged"] == 1
    assert set(body["metrics"]) == {"weight", "body_fat", "blood_pressure_systolic", "blood_pressure_diastolic", "bmi"}
    assert client.get("/profile").json()["height_cm"] == 178.0          # filled in from Withings
    rows = client.get("/measurements").json()
    assert {r["source"] for r in rows} == {"withings"}
    bmi = next(r for r in rows if r["metric"] == "bmi")
    assert bmi["value"] == 24.7

    again = client.post("/devices/withings/sync").json()
    assert again["synced"] == 0 and again["skipped"] == 5               # no duplicates
    assert len(client.get("/measurements").json()) == 5
    assert withings_on["fetch"][1][1] == 1_900_000_000                  # second sync asks only for newer data


def test_sync_refreshes_an_expired_token(client, withings_on):
    connect(client)
    db = next(main.app.dependency_overrides[get_db]())
    conn = db.query(main.models.DeviceConnection).one()
    conn.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db.commit()
    assert client.post("/devices/withings/sync").status_code == 200
    assert withings_on["refresh"] == 1
    assert withings_on["fetch"][-1][0] == "acc-2"                       # used the new access token


def test_sync_requires_a_connection_and_respects_cooldown(client, withings_on, monkeypatch):
    assert client.post("/devices/withings/sync").status_code == 404
    connect(client)
    monkeypatch.setattr(main, "DEVICE_SYNC_COOLDOWN", timedelta(minutes=1))
    assert client.post("/devices/withings/sync").status_code == 200
    assert client.post("/devices/withings/sync").status_code == 429


def test_disconnect_keeps_imported_readings(client, withings_on):
    connect(client)
    client.post("/devices/withings/sync")
    assert client.delete("/devices/withings").status_code == 204
    assert client.get("/devices").json()[0]["connected"] is False
    assert len(client.get("/measurements").json()) == 5
