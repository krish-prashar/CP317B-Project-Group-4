"""
providers/google_health.py — Fitbit and Pixel Watch through the Google Health API (cloud OAuth 2.0).

Docs: https://developers.google.com/health  (the old Fitbit Web API stopped working on Nov 2, 2026)
- Standard Google sign-in. access_type=offline + prompt=consent so Google sends a refresh token.
- While the Google Cloud app is in "Testing", only listed test users can connect and the
  refresh token expires after 7 days; the user then simply connects again.
- Data we import (read-only scopes):
    weight                    -> weight (kg)            body-fat -> body_fat (%)
    daily-resting-heart-rate  -> heart_rate (bpm), one per day
    daily-oxygen-saturation   -> oxygen_saturation (%), one per day (daily average)
    core-body-temperature     -> temperature (°C)
    height                    -> fills in the profile height
"""
import hashlib
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from providers.common import ProviderError, bmi_readings, parse_time, request_json  # noqa: F401 (bmi_readings is used by main.py)

PROVIDER = "google"
LABEL = "Fitbit / Pixel Watch"
ENV = "GOOGLE_HEALTH"          # GOOGLE_HEALTH_CLIENT_ID / _CLIENT_SECRET / _REDIRECT_URI
SUPPORTS_DEMO = False

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
DATA_URL = "https://health.googleapis.com/v4/users/me/dataTypes"
SCOPES = [
    "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
    "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
    "https://www.googleapis.com/auth/googlehealth.profile.readonly",
]
FIRST_SYNC_DAYS = 365
OVERLAP_DAYS = 2               # re-read the last two days in case a watch uploaded late
PAGE_SIZE = 1000
MAX_PAGES = 20                 # safety limit per data type and sync


def _grams_to_kg(d): return round(float(d["weightGrams"]) / 1000, 2)
def _percent(d): return round(float(d["percentage"]), 1)
def _celsius(d): return round(float(d["temperatureCelsius"]), 2)
def _bpm(d): return round(float(d["beatsPerMinute"]))
def _avg_percent(d): return round(float(d["averagePercentage"]), 1)


# (data type in the URL, field in the answer, HealthTrack metric, unit, value reader)
SAMPLE_TYPES = [
    ("weight", "weight", "weight", "kg", _grams_to_kg),
    ("body-fat", "bodyFat", "body_fat", "%", _percent),
    ("core-body-temperature", "coreBodyTemperature", "temperature", "°C", _celsius),
]
DAILY_TYPES = [
    ("daily-resting-heart-rate", "dailyRestingHeartRate", "heart_rate", "bpm", _bpm),
    ("daily-oxygen-saturation", "dailyOxygenSaturation", "oxygen_saturation", "%", _avg_percent),
]
HEIGHT_TYPE = ("height", "height")


class GoogleHealthError(ProviderError):
    pass


# ---------- OAuth ----------
def authorize_url(client_id: str, redirect_uri: str, state: str, demo: bool = False) -> str:
    return f"{AUTHORIZE_URL}?" + urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",          # ask for a refresh token
        "prompt": "consent",               # ...every time, so a reconnect gets one too
        "include_granted_scopes": "true",
        "state": state,
    })


def _token_request(form: dict) -> dict:
    try:
        body = request_json("POST", TOKEN_URL, label="Google", error_cls=GoogleHealthError, form=form) or {}
    except GoogleHealthError as exc:
        if exc.status in (400, 401):       # invalid_grant: expired (7 days in Testing) or revoked
            exc.reconnect = True
        raise
    if "access_token" not in body:
        raise GoogleHealthError("Google did not send a sign-in token")
    return {
        "access_token": body["access_token"],
        "refresh_token": body.get("refresh_token", ""),   # "" on refresh = keep the old one
        "expires_in": int(body.get("expires_in") or 3600),
        "userid": "",
    }


def exchange_code(client_id: str, client_secret: str, code: str, redirect_uri: str) -> dict:
    return _token_request({"grant_type": "authorization_code", "code": code, "client_id": client_id,
                           "client_secret": client_secret, "redirect_uri": redirect_uri})


def refresh_tokens(client_id: str, client_secret: str, refresh_token: str) -> dict:
    if not refresh_token:
        raise GoogleHealthError("No Google refresh token saved", reconnect=True)
    return _token_request({"grant_type": "refresh_token", "refresh_token": refresh_token,
                           "client_id": client_id, "client_secret": client_secret})


# ---------- Data ----------
def list_points(access_token: str, data_type: str, filter_text: str) -> list[dict]:
    """All data points of one type matching the time filter (follows pages). A type the user
    didn't allow, or that their device doesn't record, comes back empty instead of failing."""
    points: list[dict] = []
    token = None
    for _ in range(MAX_PAGES):
        params = {"pageSize": PAGE_SIZE, "filter": filter_text}
        if token:
            params["pageToken"] = token
        try:
            body = request_json("GET", f"{DATA_URL}/{data_type}/dataPoints", label="Google Health",
                                error_cls=GoogleHealthError, params=params,
                                headers={"Authorization": f"Bearer {access_token}"}) or {}
        except GoogleHealthError as exc:
            if exc.status in (403, 404):
                return points
            raise
        points.extend(body.get("dataPoints") or [])
        token = body.get("nextPageToken")
        if not token:
            break
    return points


def _snake(data_type: str) -> str:
    return data_type.replace("-", "_")


def _external_id(point: dict, metric: str, fallback: str) -> str:
    name = point.get("name") or fallback
    return f"google:{metric}:{hashlib.sha1(name.encode()).hexdigest()[:20]}"


def _day(value: dict | None) -> datetime | None:
    try:
        return datetime(int(value["year"]), int(value["month"]), int(value["day"]), 12, tzinfo=timezone.utc)
    except (TypeError, KeyError, ValueError):
        return None


def parse_sample_points(points: list[dict], field: str, metric: str, unit: str, read) -> list[dict]:
    readings = []
    for p in points:
        data = p.get(field) or {}
        when = parse_time((data.get("sampleTime") or {}).get("physicalTime"))
        try:
            value = read(data)
        except (KeyError, TypeError, ValueError):
            continue
        if when is None:
            continue
        readings.append({"metric": metric, "value": value, "unit": unit, "timestamp": when,
                         "external_id": _external_id(p, metric, f"{field}:{when.isoformat()}")})
    return readings


def parse_daily_points(points: list[dict], field: str, metric: str, unit: str, read, now: datetime) -> list[dict]:
    readings = []
    for p in points:
        data = p.get(field) or {}
        when = _day(data.get("date"))
        try:
            value = read(data)
        except (KeyError, TypeError, ValueError):
            continue
        if when is None:
            continue
        readings.append({"metric": metric, "value": value, "unit": unit, "timestamp": min(when, now),
                         "external_id": _external_id(p, metric, f"{field}:{when.date().isoformat()}")})
    return readings


def parse_heights(points: list[dict]) -> list[tuple[datetime, float]]:
    heights = []
    for p in points:
        data = p.get("height") or {}
        when = parse_time((data.get("sampleTime") or {}).get("physicalTime"))
        try:
            cm = round(float(data["heightMillimeters"]) / 10, 1)
        except (KeyError, TypeError, ValueError):
            continue
        if when is not None and cm > 0:
            heights.append((when, cm))
    return heights


def fetch_readings(access_token: str, since: int | None, now: datetime):
    """Readings since the last sync. Returns (readings, heights, marker for the next sync)."""
    start = (datetime.fromtimestamp(since, tz=timezone.utc) - timedelta(days=OVERLAP_DAYS)) if since \
        else now - timedelta(days=FIRST_SYNC_DAYS)
    since_time = start.strftime("%Y-%m-%dT%H:%M:%SZ")
    since_day = start.date().isoformat()

    readings: list[dict] = []
    for data_type, field, metric, unit, read in SAMPLE_TYPES:
        points = list_points(access_token, data_type, f'{_snake(data_type)}.sample_time.physical_time >= "{since_time}"')
        readings += parse_sample_points(points, field, metric, unit, read)
    for data_type, field, metric, unit, read in DAILY_TYPES:
        points = list_points(access_token, data_type, f'{_snake(data_type)}.date >= "{since_day}"')
        readings += parse_daily_points(points, field, metric, unit, read, now)
    height_points = list_points(access_token, HEIGHT_TYPE[0], f'height.sample_time.physical_time >= "{since_time}"')
    return readings, parse_heights(height_points), int(now.timestamp())
