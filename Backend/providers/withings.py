
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from providers.common import ProviderError

PROVIDER = "withings"
LABEL = "Withings"
ENV = "WITHINGS"               # WITHINGS_CLIENT_ID / WITHINGS_CLIENT_SECRET / WITHINGS_REDIRECT_URI
SUPPORTS_DEMO = True           # Withings has a demo account, so it can be tried without a device
FIRST_SYNC_DAYS = 365          # how far back the first sync goes
AUTHORIZE_URL = "https://account.withings.com/oauth2_user/authorize2"
TOKEN_URL = "https://wbsapi.withings.net/v2/oauth2"
MEASURE_URL = "https://wbsapi.withings.net/measure"
SCOPE = "user.metrics"          # body measurements (weight, fat, blood pressure, heart rate, SpO2, ...)
TIMEOUT_SECONDS = 15

# Withings measure type -> (HealthTrack metric, unit). Units match validation.py.
TYPE_MAP = {
    1: ("weight", "kg"),
    6: ("body_fat", "%"),                       # fat ratio
    9: ("blood_pressure_diastolic", "mmHg"),
    10: ("blood_pressure_systolic", "mmHg"),
    11: ("heart_rate", "bpm"),                  # heart pulse
    54: ("oxygen_saturation", "%"),             # SpO2
    12: ("temperature", "°C"),
    71: ("temperature", "°C"),                  # body temperature
}
HEIGHT_TYPE = 4                                 # metres; used for BMI and the profile height
REAL_MEASURES = 1                               # category 1 = real measurements (2 = user goals)


class WithingsError(ProviderError):
    """Withings answered with an error status, or could not be reached."""


# HTTP
def post_form(url: str, data: dict, access_token: str | None = None) -> dict:
    
    request = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(), method="POST")
    request.add_header("Content-Type", "application/x-www-form-urlencoded")
    if access_token:
        request.add_header("Authorization", f"Bearer {access_token}")
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode())
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise WithingsError(f"Could not reach Withings: {exc}") from exc
    status = payload.get("status")
    if status != 0:
        raise WithingsError(f"Withings returned an error (status {status})", status)
    return payload.get("body") or {}


# OAuth 
def authorize_url(client_id: str, redirect_uri: str, state: str, demo: bool = False) -> str:
    """Link to the Withings sign-in page. demo=True signs in as Withings' demo user (no device needed)."""
    params = {
        "response_type": "code",
        "client_id": client_id,
        "scope": SCOPE,
        "redirect_uri": redirect_uri,
        "state": state,
    }
    if demo:
        params["mode"] = "demo"
    return f"{AUTHORIZE_URL}?{urllib.parse.urlencode(params)}"


def _tokens(body: dict) -> dict:
    return {
        "access_token": body["access_token"],
        "refresh_token": body["refresh_token"],
        "expires_in": int(body.get("expires_in", 10800)),
        "userid": str(body.get("userid", "")),
    }


def exchange_code(client_id: str, client_secret: str, code: str, redirect_uri: str) -> dict:
    """Trade the one-time code from the callback for tokens."""
    return _tokens(post_form(TOKEN_URL, {
        "action": "requesttoken",
        "grant_type": "authorization_code",
        "client_id": client_id,
        "client_secret": client_secret,
        "code": code,
        "redirect_uri": redirect_uri,
    }))


def refresh_tokens(client_id: str, client_secret: str, refresh_token: str) -> dict:
    """New access token (and a new refresh token, which must replace the old one)."""
    return _tokens(post_form(TOKEN_URL, {
        "action": "requesttoken",
        "grant_type": "refresh_token",
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
    }))


# ---------- Measurements ----------
def fetch_measure_groups(access_token: str, lastupdate: int) -> tuple[list[dict], int | None]:
    """All measurement groups added or changed since `lastupdate` (Unix time), following
    pagination. Returns (groups, updatetime) — keep updatetime for the next sync."""
    meastypes = ",".join(str(t) for t in sorted({*TYPE_MAP, HEIGHT_TYPE}))
    groups: list[dict] = []
    updatetime = None
    offset = None
    while True:
        params = {"action": "getmeas", "meastypes": meastypes, "category": REAL_MEASURES, "lastupdate": lastupdate}
        if offset is not None:
            params["offset"] = offset
        body = post_form(MEASURE_URL, params, access_token)
        groups.extend(body.get("measuregrps") or [])
        updatetime = body.get("updatetime", updatetime)
        if not body.get("more"):
            return groups, updatetime
        offset = body.get("offset")


def decode(value: int, unit: int) -> float:
    """Withings stores 75.00 kg as value=7500, unit=-2."""
    return round(value * 10 ** unit, 2)


def parse_groups(groups: list[dict]) -> tuple[list[dict], list[tuple[datetime, float]]]:
    """Withings measurement groups -> (readings, heights).

    readings: [{metric, value, unit, timestamp, external_id}] ready to save.
              external_id ("withings:<group id>:<type>") lets a re-sync skip what is already saved.
    heights:  [(timestamp, height_cm)] so the backend can fill in the profile height.
    """
    readings: list[dict] = []
    heights: list[tuple[datetime, float]] = []
    for group in groups:
        if group.get("category", REAL_MEASURES) != REAL_MEASURES:
            continue
        when = datetime.fromtimestamp(group["date"], tz=timezone.utc)
        grpid = group.get("grpid")
        for m in group.get("measures") or []:
            mtype = m.get("type")
            value = decode(m["value"], m["unit"])
            if mtype == HEIGHT_TYPE:
                heights.append((when, round(value * 100, 1)))
            elif mtype in TYPE_MAP:
                metric, unit = TYPE_MAP[mtype]
                readings.append({
                    "metric": metric,
                    "value": value,
                    "unit": unit,
                    "timestamp": when,
                    "external_id": f"{PROVIDER}:{grpid}:{mtype}",
                })
    return readings, heights


def bmi_readings(readings: list[dict], height_cm: float | None) -> list[dict]:
    """Withings does not send BMI, so add one for each weight, using the user's height."""
    if not height_cm:
        return []
    out = []
    for r in readings:
        if r["metric"] == "weight":
            out.append({
                "metric": "bmi",
                "value": round(r["value"] / (height_cm / 100) ** 2, 1),
                "unit": "kg/m²",
                "timestamp": r["timestamp"],
                "external_id": r["external_id"].rsplit(":", 1)[0] + ":bmi",
            })
    return out


def fetch_readings(access_token: str, since: int | None, now: datetime):
    """Readings since the last sync (same shape as the other brands):
    (readings, heights, marker for the next sync)."""
    lastupdate = since or int((now - timedelta(days=FIRST_SYNC_DAYS)).timestamp())
    groups, updatetime = fetch_measure_groups(access_token, lastupdate)
    readings, heights = parse_groups(groups)
    return readings, heights, updatetime or since
