"""Unit tests for providers/withings.py and devices.py (no server, no network)."""
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

import devices
from providers import withings

SECRET = "test-secret"


# ---------- value decoding + type mapping ----------
def test_decode_value_and_unit_exponent():
    assert withings.decode(7500, -2) == 75.0
    assert withings.decode(1834, -1) == 183.4
    assert withings.decode(72, 0) == 72


def group(grpid, date, measures, category=1):
    return {"grpid": grpid, "date": date, "category": category,
            "measures": [{"type": t, "value": v, "unit": u} for t, v, u in measures]}


def test_parse_groups_maps_types_to_metrics():
    ts = 1764230400  # 2025-11-27 08:00 UTC
    readings, heights = withings.parse_groups([
        group(11, ts, [(1, 7840, -2), (6, 1830, -2)]),                  # scale: weight + fat ratio
        group(12, ts + 60, [(10, 124, 0), (9, 78, 0), (11, 64, 0)]),     # BP cuff: sys, dia, pulse
        group(13, ts + 120, [(54, 97, 0), (71, 3670, -2)]),              # SpO2 + body temperature
        group(14, ts + 180, [(4, 1780, -3)]),                            # height 1.780 m
    ])
    got = {(r["metric"], r["value"], r["unit"]) for r in readings}
    assert got == {
        ("weight", 78.4, "kg"), ("body_fat", 18.3, "%"),
        ("blood_pressure_systolic", 124, "mmHg"), ("blood_pressure_diastolic", 78, "mmHg"),
        ("heart_rate", 64, "bpm"), ("oxygen_saturation", 97, "%"), ("temperature", 36.7, "°C"),
    }
    assert heights == [(datetime.fromtimestamp(ts + 180, tz=timezone.utc), 178.0)]
    bp = [r for r in readings if r["metric"].startswith("blood_pressure")]
    assert bp[0]["timestamp"] == bp[1]["timestamp"]          # pairs into one "124/78" in the app
    assert readings[0]["external_id"] == "withings:11:1"


def test_parse_groups_skips_goals_and_unknown_types():
    readings, _ = withings.parse_groups([
        group(1, 1764230400, [(1, 7000, -2)], category=2),   # a weight *goal*, not a measurement
        group(2, 1764230400, [(999, 5, 0)]),                  # type HealthTrack doesn't track
    ])
    assert readings == []


def test_bmi_added_for_each_weight_when_height_known():
    readings, _ = withings.parse_groups([group(21, 1764230400, [(1, 7840, -2)])])
    bmi = withings.bmi_readings(readings, 178)
    assert bmi == [{"metric": "bmi", "value": 24.7, "unit": "kg/m²",
                    "timestamp": readings[0]["timestamp"], "external_id": "withings:21:bmi"}]
    assert withings.bmi_readings(readings, None) == []


# ---------- OAuth link ----------
def test_authorize_url_has_required_params_and_demo_mode():
    url = withings.authorize_url("my-client", "https://api.example/withings/callback", "STATE", demo=True)
    parsed = urlparse(url)
    q = {k: v[0] for k, v in parse_qs(parsed.query).items()}
    assert f"{parsed.scheme}://{parsed.netloc}{parsed.path}" == withings.AUTHORIZE_URL
    assert q == {"response_type": "code", "client_id": "my-client", "scope": "user.metrics",
                 "redirect_uri": "https://api.example/withings/callback", "state": "STATE", "mode": "demo"}
    assert "mode" not in withings.authorize_url("c", "r", "s")


# ---------- pagination ----------
def test_fetch_follows_pagination(monkeypatch):
    pages = iter([
        {"measuregrps": [group(1, 1764230400, [(1, 7000, -2)])], "more": 1, "offset": 1, "updatetime": 111},
        {"measuregrps": [group(2, 1764230500, [(1, 7010, -2)])], "more": 0, "updatetime": 222},
    ])
    calls = []
    monkeypatch.setattr(withings, "post_form", lambda url, data, token=None: calls.append(data) or next(pages))
    groups, updatetime = withings.fetch_measure_groups("tok", lastupdate=0)
    assert [g["grpid"] for g in groups] == [1, 2] and updatetime == 222
    assert "offset" not in calls[0] and calls[1]["offset"] == 1
    assert calls[0]["category"] == 1


# ---------- token encryption + signed state ----------
def test_tokens_are_encrypted_and_round_trip():
    stored = devices.encrypt_token("access-123", SECRET)
    assert "access-123" not in stored
    assert devices.decrypt_token(stored, SECRET) == "access-123"
    assert devices.decrypt_token(stored, "a-different-secret") is None


def test_state_round_trip_and_rejections():
    state = devices.make_state(7, "withings", "http://localhost:5500", SECRET)
    assert devices.read_state(state, "withings", SECRET) == {"user_id": 7, "return_to": "http://localhost:5500"}
    assert devices.read_state(state, "polar", SECRET) is None          # wrong provider
    assert devices.read_state(state, "withings", "other-secret") is None  # forged / wrong key
    assert devices.read_state("not-a-token", "withings", SECRET) is None
