"""
providers/polar.py — Polar watches through the Polar AccessLink API (cloud OAuth 2.0).

Docs: https://www.polar.com/accesslink-api/
- Polar tokens last about a year and cannot be refreshed: when one expires the user connects again.
- After the first sign-in the user must be "registered" with our Polar client (POST /v3/users)
  before Polar shares any data.
- Data we import:
    physical info     -> weight (kg), resting heart rate (bpm); height fills in the profile
    continuous HR     -> one heart_rate reading per finished day (the day's average)
    SpO2 tests        -> oxygen_saturation (%) — only watches with Polar's Elixir sensors
  Polar only serves the last 28 days of heart rate and SpO2, so a sync looks back at most 28 days.
"""
import base64
from urllib.parse import urlencode
from datetime import date, datetime, time, timedelta, timezone

from providers.common import ProviderError, bmi_readings, parse_time, request_json  # noqa: F401 (bmi_readings is used by main.py)

PROVIDER = "polar"
LABEL = "Polar"
ENV = "POLAR"                  # POLAR_CLIENT_ID / POLAR_CLIENT_SECRET / POLAR_REDIRECT_URI
SUPPORTS_DEMO = False

AUTHORIZE_URL = "https://flow.polar.com/oauth2/authorization"
TOKEN_URL = "https://polarremote.com/v2/oauth2/token"
API_URL = "https://www.polaraccesslink.com/v3"
SCOPE = "accesslink.read_all"
MAX_DAYS = 28                  # Polar's limit for heart rate and SpO2 date ranges


class PolarError(ProviderError):
    pass


def _call(method, path, access_token=None, **kwargs):
    headers = kwargs.pop("headers", {})
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    return request_json(method, f"{API_URL}{path}", label=LABEL, error_cls=PolarError, headers=headers, **kwargs)


# ---------- OAuth ----------
def authorize_url(client_id: str, redirect_uri: str, state: str, demo: bool = False) -> str:
    return f"{AUTHORIZE_URL}?" + urlencode({
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": SCOPE,
        "state": state,
    })


def exchange_code(client_id: str, client_secret: str, code: str, redirect_uri: str) -> dict:
    basic = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
    body = request_json("POST", TOKEN_URL, label=LABEL, error_cls=PolarError,
                        headers={"Authorization": f"Basic {basic}"},
                        form={"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri}) or {}
    if "access_token" not in body:
        raise PolarError("Polar did not send a sign-in token")
    return {
        "access_token": body["access_token"],
        "refresh_token": "",                                   # Polar has no refresh tokens
        "expires_in": int(body.get("expires_in") or 365 * 24 * 3600),
        "userid": str(body.get("x_user_id") or ""),
    }


def refresh_tokens(client_id: str, client_secret: str, refresh_token: str) -> dict:
    raise PolarError("The Polar sign-in has expired", reconnect=True)


def after_connect(access_token: str, tokens: dict, user_id: int) -> None:
    """Register the Polar user with our client. 409 = already registered, which is fine."""
    member_id = f"healthtrack-{user_id}-{tokens.get('userid') or 'user'}"
    try:
        _call("POST", "/users", access_token, json_body={"member-id": member_id})
    except PolarError as exc:
        if exc.status != 409:
            raise


# ---------- Data ----------
def _optional(path, access_token, params=None):
    """GET that treats "no data" (204/404) and "not available for this watch" (403) as empty."""
    try:
        return _call("GET", path, access_token, params=params)
    except PolarError as exc:
        if exc.status in (403, 404):
            return None
        raise


def _as_list(payload, key_hint: str) -> list[dict]:
    """Polar answers with a list, an object holding a list, or a single object."""
    if payload is None:
        return []
    if isinstance(payload, list):
        return [p for p in payload if isinstance(p, dict)]
    if isinstance(payload, dict):
        if key_hint in payload:
            return [payload]
        for value in payload.values():
            if isinstance(value, list) and value and isinstance(value[0], dict):
                return value
    return []


def _noon(day: str) -> datetime:
    return datetime.combine(date.fromisoformat(day), time(12, 0), tzinfo=timezone.utc)


def parse_physical_info(info: dict | None, now: datetime) -> tuple[list[dict], list[tuple[datetime, float]]]:
    if not info:
        return [], []
    when = parse_time(info.get("modified")) or parse_time(info.get("created")) or now
    stamp = int(when.timestamp())
    readings, heights = [], []
    for field, metric, unit in (("weight", "weight", "kg"), ("resting_heart_rate", "heart_rate", "bpm")):
        value = info.get(field)
        if isinstance(value, (int, float)) and value > 0:
            readings.append({"metric": metric, "value": round(float(value), 1), "unit": unit,
                             "timestamp": when, "external_id": f"polar:physical:{stamp}:{metric}"})
    height = info.get("height")
    if isinstance(height, (int, float)) and height > 0:
        heights.append((when, round(float(height), 1)))
    return readings, heights


def parse_heart_rate_days(days: list[dict], last_day: date) -> list[dict]:
    """One heart_rate reading per finished day: the average of Polar's 5-minute samples."""
    readings = []
    for day in days:
        day_text = day.get("date")
        samples = [s.get("heart_rate") for s in day.get("heart_rate_samples") or []]
        samples = [s for s in samples if isinstance(s, (int, float)) and s > 0]
        if not day_text or not samples or date.fromisoformat(day_text) > last_day:
            continue
        readings.append({"metric": "heart_rate", "value": round(sum(samples) / len(samples)), "unit": "bpm",
                         "timestamp": _noon(day_text), "external_id": f"polar:hr:{day_text}"})
    return readings


def parse_spo2(tests: list[dict]) -> list[dict]:
    readings = []
    for test in tests:
        value = test.get("blood_oxygen_percent")
        when = parse_time(test.get("test_time"), test.get("time_zone_offset"))
        if not isinstance(value, (int, float)) or value <= 0 or when is None:
            continue
        readings.append({"metric": "oxygen_saturation", "value": round(float(value), 1), "unit": "%",
                         "timestamp": when, "external_id": f"polar:spo2:{int(when.timestamp())}"})
    return readings


def fetch_readings(access_token: str, since: int | None, now: datetime):
    """Readings since the last sync. Returns (readings, heights, marker for the next sync)."""
    readings, heights = parse_physical_info(_optional("/users/physical-info", access_token), now)

    yesterday = now.date() - timedelta(days=1)          # today's heart rate isn't finished yet
    first = now.date() - timedelta(days=MAX_DAYS - 1)
    if since:                                            # look back one extra day for late uploads
        first = max(first, datetime.fromtimestamp(since, tz=timezone.utc).date() - timedelta(days=1))
    if first <= yesterday:
        params = {"from": first.isoformat(), "to": yesterday.isoformat()}
        days = _as_list(_optional("/users/continuous-heart-rate", access_token, params), "heart_rate_samples")
        readings += parse_heart_rate_days(days, yesterday)
    params = {"from": first.isoformat(), "to": now.date().isoformat()}
    readings += parse_spo2(_as_list(_optional("/users/biosensing/spo2", access_token, params), "blood_oxygen_percent"))
    return readings, heights, int(now.timestamp())
