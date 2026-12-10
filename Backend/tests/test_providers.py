"""Unit tests for providers/polar.py, providers/google_health.py and providers/common.py.
No server and no network: every call to Polar or Google is faked."""
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import pytest

import providers
from providers import common, google_health, polar, withings

NOW = datetime(2026, 12, 10, 18, 0, tzinfo=timezone.utc)


def query(url):
    return {k: v[0] for k, v in parse_qs(urlparse(url).query).items()}


# ---------- registry + shared helpers ----------
def test_registry_lists_every_brand_with_the_same_pieces():
    assert list(providers.ALL) == ["withings", "polar", "google"]
    for module in providers.ALL.values():
        for name in ("PROVIDER", "LABEL", "ENV", "SUPPORTS_DEMO", "authorize_url", "exchange_code",
                     "refresh_tokens", "fetch_readings", "bmi_readings"):
            assert hasattr(module, name), f"{module.__name__} is missing {name}"


@pytest.mark.parametrize("text, expected", [
    ("2026-03-01T08:00:00Z", datetime(2026, 3, 1, 8, tzinfo=timezone.utc)),
    ("2026-03-01T08:00:00.123456789Z", datetime(2026, 3, 1, 8, 0, 0, 123456, tzinfo=timezone.utc)),
    ("2026-03-01T10:00:00+02:00", datetime(2026, 3, 1, 8, tzinfo=timezone.utc)),
    ("2026-03-01T08:00:00", datetime(2026, 3, 1, 8, tzinfo=timezone.utc)),
])
def test_parse_time_handles_zones_and_nanoseconds(text, expected):
    assert common.parse_time(text) == expected


def test_parse_time_uses_offset_for_times_without_a_zone():
    assert common.parse_time("2026-03-01T10:00:00", offset_minutes=120) == datetime(2026, 3, 1, 8, tzinfo=timezone.utc)
    assert common.parse_time("not a date") is None and common.parse_time(None) is None


def test_bmi_readings_get_their_own_ids():
    weight = {"metric": "weight", "value": 78.4, "unit": "kg", "timestamp": NOW, "external_id": "google:weight:abc"}
    [bmi] = common.bmi_readings([weight], 178)
    assert bmi["value"] == 24.7 and bmi["external_id"] == "google:weight:abc:bmi"
    assert common.bmi_readings([weight], None) == []


def test_withings_error_is_a_provider_error():
    assert issubclass(withings.WithingsError, common.ProviderError)


def test_withings_fetch_readings_uses_the_last_update_marker(monkeypatch):
    calls = []

    def fake_fetch(token, lastupdate):
        calls.append(lastupdate)
        return [{"grpid": 1, "date": 1764230400, "category": 1, "measures": [{"type": 1, "value": 7840, "unit": -2}]}], 1_900_000_000

    monkeypatch.setattr(withings, "fetch_measure_groups", fake_fetch)
    readings, heights, marker = withings.fetch_readings("tok", None, NOW)
    assert readings[0]["metric"] == "weight" and marker == 1_900_000_000
    assert calls[0] == int((NOW - timedelta(days=365)).timestamp())      # first sync: one year back
    withings.fetch_readings("tok", 1_800_000_000, NOW)
    assert calls[1] == 1_800_000_000


# ---------- Polar ----------
def test_polar_authorize_url():
    q = query(polar.authorize_url("cid", "https://api.example/polar/callback", "st"))
    assert q == {"response_type": "code", "client_id": "cid", "redirect_uri": "https://api.example/polar/callback",
                 "scope": "accesslink.read_all", "state": "st"}


def test_polar_exchange_code_uses_basic_auth_and_has_no_refresh_token(monkeypatch):
    seen = {}

    def fake(method, url, **kw):
        seen.update(kw, method=method, url=url)
        return {"access_token": "acc", "token_type": "bearer", "expires_in": 31535999, "x_user_id": 10579}

    monkeypatch.setattr(polar, "request_json", fake)
    tokens = polar.exchange_code("cid", "sec", "code-1", "https://cb")
    assert tokens == {"access_token": "acc", "refresh_token": "", "expires_in": 31535999, "userid": "10579"}
    assert seen["url"] == polar.TOKEN_URL and seen["headers"]["Authorization"] == "Basic Y2lkOnNlYw=="
    assert seen["form"] == {"grant_type": "authorization_code", "code": "code-1", "redirect_uri": "https://cb"}


def test_polar_cannot_refresh_so_the_user_reconnects():
    with pytest.raises(polar.PolarError) as err:
        polar.refresh_tokens("cid", "sec", "")
    assert err.value.reconnect


def test_polar_after_connect_registers_the_user_and_accepts_already_registered(monkeypatch):
    bodies = []

    def ok(method, url, **kw):
        bodies.append((method, url, kw["json_body"], kw["headers"]["Authorization"]))

    monkeypatch.setattr(polar, "request_json", ok)
    polar.after_connect("acc", {"userid": "10579"}, 7)
    assert bodies == [("POST", f"{polar.API_URL}/users", {"member-id": "healthtrack-7-10579"}, "Bearer acc")]

    def conflict(method, url, **kw):
        raise polar.PolarError("already", 409)

    monkeypatch.setattr(polar, "request_json", conflict)
    polar.after_connect("acc", {"userid": "10579"}, 7)                 # no error

    def forbidden(method, url, **kw):
        raise polar.PolarError("consents missing", 403)

    monkeypatch.setattr(polar, "request_json", forbidden)
    with pytest.raises(polar.PolarError):
        polar.after_connect("acc", {"userid": "10579"}, 7)


def test_polar_physical_info_gives_weight_resting_hr_and_height():
    readings, heights = polar.parse_physical_info(
        {"weight": 70.5, "height": 175, "resting_heart_rate": 60, "created": "2024-06-01T12:00:00Z"}, NOW)
    when = datetime(2024, 6, 1, 12, tzinfo=timezone.utc)
    assert {(r["metric"], r["value"], r["unit"]) for r in readings} == {("weight", 70.5, "kg"), ("heart_rate", 60.0, "bpm")}
    assert heights == [(when, 175.0)]
    assert readings[0]["external_id"] == f"polar:physical:{int(when.timestamp())}:weight"
    assert polar.parse_physical_info(None, NOW) == ([], [])


def test_polar_heart_rate_becomes_one_daily_average_for_finished_days():
    days = [
        {"date": "2026-12-08", "heart_rate_samples": [{"heart_rate": 60, "sample_time": "00:02:08"},
                                                      {"heart_rate": 80, "sample_time": "00:07:08"}]},
        {"date": "2026-12-09", "heart_rate_samples": []},                         # no samples: skipped
        {"date": "2026-12-10", "heart_rate_samples": [{"heart_rate": 70}]},       # today: not finished
    ]
    [r] = polar.parse_heart_rate_days(days, last_day=NOW.date() - timedelta(days=1))
    assert (r["metric"], r["value"], r["external_id"]) == ("heart_rate", 70, "polar:hr:2026-12-08")
    assert r["timestamp"] == datetime(2026, 12, 8, 12, tzinfo=timezone.utc)


def test_polar_spo2_tests_use_the_watch_time_zone():
    [r] = polar.parse_spo2([
        {"test_time": "2026-12-09T07:30:00", "time_zone_offset": 120, "blood_oxygen_percent": 97},
        {"test_time": "2026-12-09T08:00:00", "blood_oxygen_percent": None},
    ])
    assert (r["metric"], r["value"], r["unit"]) == ("oxygen_saturation", 97.0, "%")
    assert r["timestamp"] == datetime(2026, 12, 9, 5, 30, tzinfo=timezone.utc)


def test_polar_answer_shapes_are_all_understood():
    day = {"date": "2026-12-08", "heart_rate_samples": []}
    assert polar._as_list(day, "heart_rate_samples") == [day]
    assert polar._as_list([day], "heart_rate_samples") == [day]
    assert polar._as_list({"heart_rates": [day]}, "heart_rate_samples") == [day]
    assert polar._as_list(None, "heart_rate_samples") == []


def test_polar_fetch_readings_asks_for_at_most_28_days_and_skips_missing_features(monkeypatch):
    calls = []

    def fake(method, url, **kw):
        calls.append((url, kw.get("params")))
        if url.endswith("/physical-info"):
            return {"weight": 70.5, "created": "2026-12-01T12:00:00Z"}
        if url.endswith("/continuous-heart-rate"):
            return [{"date": "2026-12-09", "heart_rate_samples": [{"heart_rate": 64}]}]
        raise polar.PolarError("not available for this watch", 403)              # SpO2

    monkeypatch.setattr(polar, "request_json", fake)
    readings, heights, marker = polar.fetch_readings("acc", None, NOW)
    assert {r["metric"] for r in readings} == {"weight", "heart_rate"}
    assert marker == int(NOW.timestamp())
    hr_params = dict(calls)[f"{polar.API_URL}/users/continuous-heart-rate"]
    assert hr_params == {"from": "2026-11-13", "to": "2026-12-09"}                # 27 days back + yesterday

    calls.clear()
    polar.fetch_readings("acc", int(datetime(2026, 12, 9, 9, tzinfo=timezone.utc).timestamp()), NOW)
    assert dict(calls)[f"{polar.API_URL}/users/continuous-heart-rate"] == {"from": "2026-12-08", "to": "2026-12-09"}


def test_polar_expired_token_while_fetching_means_reconnect(monkeypatch):
    def unauthorized(method, url, **kw):
        raise polar.PolarError("expired", 401, reconnect=True)

    monkeypatch.setattr(polar, "request_json", unauthorized)
    with pytest.raises(polar.PolarError) as err:
        polar.fetch_readings("acc", None, NOW)
    assert err.value.reconnect


# ---------- Google Health (Fitbit / Pixel Watch) ----------
def test_google_authorize_url_asks_for_offline_access_and_read_only_scopes():
    q = query(google_health.authorize_url("cid", "https://api.example/google/callback", "st"))
    assert q["client_id"] == "cid" and q["redirect_uri"] == "https://api.example/google/callback"
    assert q["access_type"] == "offline" and q["prompt"] == "consent" and q["state"] == "st"
    assert all(s.endswith(".readonly") for s in q["scope"].split(" "))
    assert len(q["scope"].split(" ")) == 3


def test_google_refresh_keeps_old_refresh_token_and_flags_expired_ones(monkeypatch):
    monkeypatch.setattr(google_health, "request_json",
                        lambda method, url, **kw: {"access_token": "acc-2", "expires_in": 3599})
    assert google_health.refresh_tokens("cid", "sec", "ref-1") == {
        "access_token": "acc-2", "refresh_token": "", "expires_in": 3599, "userid": ""}

    def invalid_grant(method, url, **kw):
        raise google_health.GoogleHealthError("invalid_grant", 400)

    monkeypatch.setattr(google_health, "request_json", invalid_grant)
    with pytest.raises(google_health.GoogleHealthError) as err:
        google_health.refresh_tokens("cid", "sec", "ref-1")
    assert err.value.reconnect                     # 7-day expiry in Testing mode: connect again


def point(name, field, data):
    return {"name": f"users/me/dataTypes/x/dataPoints/{name}", field: data}


def sample_time(text):
    return {"physicalTime": text, "utcOffset": "0s"}


def test_google_sample_points_are_converted():
    weights = google_health.parse_sample_points(
        [point("w1", "weight", {"sampleTime": sample_time("2026-12-01T07:00:00Z"), "weightGrams": 78400}),
         point("w2", "weight", {"sampleTime": sample_time("2026-12-02T07:00:00Z")})],          # no value: skipped
        "weight", "weight", "kg", google_health._grams_to_kg)
    assert [(r["value"], r["unit"]) for r in weights] == [(78.4, "kg")]
    assert weights[0]["timestamp"] == datetime(2026, 12, 1, 7, tzinfo=timezone.utc)
    assert weights[0]["external_id"].startswith("google:weight:") and len(weights[0]["external_id"]) <= 80

    fat = google_health.parse_sample_points(
        [point("f1", "bodyFat", {"sampleTime": sample_time("2026-12-01T07:00:00Z"), "percentage": 18.34})],
        "bodyFat", "body_fat", "%", google_health._percent)
    assert fat[0]["value"] == 18.3


def test_google_daily_points_use_the_date_and_never_the_future():
    points = [
        point("r1", "dailyRestingHeartRate", {"date": {"year": 2026, "month": 12, "day": 9}, "beatsPerMinute": "58"}),
        point("r2", "dailyRestingHeartRate", {"date": {"year": 2026, "month": 12, "day": 10}, "beatsPerMinute": "57"}),
    ]
    early = datetime(2026, 12, 10, 6, tzinfo=timezone.utc)
    readings = google_health.parse_daily_points(points, "dailyRestingHeartRate", "heart_rate", "bpm",
                                                google_health._bpm, early)
    assert [(r["value"], r["timestamp"]) for r in readings] == [
        (58, datetime(2026, 12, 9, 12, tzinfo=timezone.utc)),
        (57, early),                                           # today's noon hasn't happened yet
    ]


def test_google_heights_fill_the_profile():
    assert google_health.parse_heights([
        point("h1", "height", {"sampleTime": sample_time("2026-01-01T00:00:00Z"), "heightMillimeters": "1780"})
    ]) == [(datetime(2026, 1, 1, tzinfo=timezone.utc), 178.0)]


def test_google_list_points_follows_pages_and_skips_types_not_allowed(monkeypatch):
    pages = {None: {"dataPoints": [{"name": "a"}], "nextPageToken": "p2"}, "p2": {"dataPoints": [{"name": "b"}]}}
    seen = []

    def fake(method, url, **kw):
        seen.append(kw["params"])
        if "body-fat" in url:
            raise google_health.GoogleHealthError("scope not granted", 403)
        return pages[kw["params"].get("pageToken")]

    monkeypatch.setattr(google_health, "request_json", fake)
    assert google_health.list_points("acc", "weight", 'weight.sample_time.physical_time >= "x"') == [{"name": "a"}, {"name": "b"}]
    assert seen[0]["filter"] == 'weight.sample_time.physical_time >= "x"' and seen[1]["pageToken"] == "p2"
    assert google_health.list_points("acc", "body-fat", "f") == []


def test_google_fetch_readings_builds_filters_from_the_last_sync(monkeypatch):
    filters = {}

    def fake_list(access, data_type, filter_text):
        filters[data_type] = filter_text
        if data_type == "weight":
            return [point("w1", "weight", {"sampleTime": sample_time("2026-12-09T07:00:00Z"), "weightGrams": 70000})]
        if data_type == "daily-oxygen-saturation":
            return [point("o1", "dailyOxygenSaturation", {"date": {"year": 2026, "month": 12, "day": 9},
                                                          "averagePercentage": 96.4, "lowerBoundPercentage": 94,
                                                          "upperBoundPercentage": 99})]
        return []

    monkeypatch.setattr(google_health, "list_points", fake_list)
    readings, heights, marker = google_health.fetch_readings("acc", None, NOW)
    assert {(r["metric"], r["value"]) for r in readings} == {("weight", 70.0), ("oxygen_saturation", 96.4)}
    assert filters["weight"] == 'weight.sample_time.physical_time >= "2025-12-10T18:00:00Z"'     # first sync: a year
    assert filters["daily-resting-heart-rate"] == 'daily_resting_heart_rate.date >= "2025-12-10"'
    assert marker == int(NOW.timestamp()) and heights == []

    google_health.fetch_readings("acc", int(NOW.timestamp()), NOW)
    assert filters["body-fat"] == 'body_fat.sample_time.physical_time >= "2026-12-08T18:00:00Z"'  # 2-day overlap


def test_request_json_reports_http_status_and_401_means_reconnect(monkeypatch):
    import io
    import urllib.error

    def fail(code):
        def urlopen(request, timeout):
            raise urllib.error.HTTPError(request.full_url, code, "error", {}, io.BytesIO(b"{}"))
        return urlopen

    monkeypatch.setattr(common.urllib.request, "urlopen", fail(401))
    with pytest.raises(common.ProviderError) as err:
        common.request_json("GET", "https://api.example/x", label="Polar")
    assert err.value.status == 401 and err.value.reconnect and "Polar" in str(err.value)

    monkeypatch.setattr(common.urllib.request, "urlopen", fail(500))
    with pytest.raises(common.ProviderError) as err:
        common.request_json("GET", "https://api.example/x", label="Polar")
    assert err.value.status == 500 and not err.value.reconnect


def test_request_json_sends_form_or_json_and_reads_the_answer(monkeypatch):
    import io
    sent = {}

    class Answer(io.BytesIO):
        def __enter__(self): return self
        def __exit__(self, *a): return False

    def urlopen(request, timeout):
        sent.update(url=request.full_url, data=request.data, ctype=request.get_header("Content-type"),
                    method=request.get_method())
        return Answer(b'{"ok": true}')

    monkeypatch.setattr(common.urllib.request, "urlopen", urlopen)
    assert common.request_json("GET", "https://api.example/x", label="L", params={"a": "1 2"}) == {"ok": True}
    assert sent["url"] == "https://api.example/x?a=1+2" and sent["data"] is None and sent["method"] == "GET"
    common.request_json("POST", "https://api.example/x", label="L", form={"code": "c"})
    assert sent["data"] == b"code=c" and sent["ctype"] == "application/x-www-form-urlencoded"
    common.request_json("POST", "https://api.example/x", label="L", json_body={"member-id": "m"})
    assert sent["data"] == b'{"member-id": "m"}' and sent["ctype"] == "application/json"
