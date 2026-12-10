"""Shared helpers for the device brands in this folder (HTTP calls, errors, BMI)."""
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

TIMEOUT_SECONDS = 15


class ProviderError(Exception):
    """The brand's server answered with an error, or could not be reached.

    reconnect=True means the saved sign-in no longer works (expired or revoked),
    so the user has to connect the brand again.
    """

    def __init__(self, message: str, status: int | None = None, reconnect: bool = False):
        super().__init__(message)
        self.status = status
        self.reconnect = reconnect


def request_json(method: str, url: str, *, label: str, error_cls=ProviderError,
                 params: dict | None = None, form: dict | None = None, json_body=None,
                 headers: dict | None = None):
    """Call a JSON API. Returns the decoded body (None for an empty answer).
    HTTP errors raise error_cls with the status code; 401 means "connect again"."""
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    data = None
    request_headers = {"Accept": "application/json", **(headers or {})}
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        request_headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif json_body is not None:
        data = json.dumps(json_body).encode()
        request_headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, method=method, headers=request_headers)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read().decode()
    except urllib.error.HTTPError as exc:
        raise error_cls(f"{label} returned an error (HTTP {exc.code})", exc.code, reconnect=exc.code == 401) from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise error_cls(f"Could not reach {label}: {exc}") from exc
    if not raw.strip():
        return None
    try:
        return json.loads(raw)
    except ValueError as exc:
        raise error_cls(f"{label} sent an answer HealthTrack could not read") from exc


def parse_time(value: str | None, offset_minutes: int | None = None) -> datetime | None:
    """ISO 8601 / RFC 3339 text -> aware UTC datetime. Handles "Z", nanoseconds and
    times without a zone (taken as UTC, or as `offset_minutes` from UTC when given)."""
    if not value:
        return None
    text = value.strip().replace("Z", "+00:00")
    if "." in text:                                  # Python reads at most 6 fraction digits
        head, rest = text.split(".", 1)
        digits = rest[:len(rest) - len(rest.lstrip("0123456789"))]
        zone = rest[len(digits):]
        text = f"{head}.{digits[:6]}{zone}"
    try:
        when = datetime.fromisoformat(text)
    except ValueError:
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone(timedelta(minutes=offset_minutes or 0)))
    return when.astimezone(timezone.utc)


def bmi_readings(readings: list[dict], height_cm: float | None) -> list[dict]:
    """Add a BMI for each weight reading, using the user's height."""
    if not height_cm:
        return []
    return [{
        "metric": "bmi",
        "value": round(r["value"] / (height_cm / 100) ** 2, 1),
        "unit": "kg/m²",
        "timestamp": r["timestamp"],
        "external_id": r["external_id"] + ":bmi",
    } for r in readings if r["metric"] == "weight"]
