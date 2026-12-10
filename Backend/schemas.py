"""
schemas.py — Pydantic models that validate request bodies and shape responses.
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field, field_validator

# Flexible metric names (weight, bmi, body_fat, heart_rate, hrv, blood_pressure_systolic, ...).
# Lowercase snake_case, max 32 chars to match models.Measurement.metric.
MetricName = Annotated[str, Field(min_length=1, max_length=32, pattern=r"^[a-z0-9_]+$")]

FUTURE_TOLERANCE = timedelta(minutes=5)  # allow small clock differences between devices


def to_utc(dt: datetime) -> datetime:
    """SQLite does not store timezone offsets, so everything is saved as UTC.
    Naive datetimes are assumed to already be UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


# ---------- Auth ----------
# Usernames: 3-32 letters, digits, dots, dashes or underscores, starting with a letter or digit,
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$")


def normalize_username(v: str) -> str:
    v = v.strip().lower()
    if not USERNAME_PATTERN.match(v):
        raise ValueError("Username must be 3-32 letters, digits, dots, dashes or underscores")
    return v


class UserCreate(BaseModel):
    email: EmailStr
    username: str
    password: str = Field(min_length=8, max_length=72)  # bcrypt only uses the first 72 bytes
    full_name: str | None = Field(default=None, max_length=120)

    @field_validator("username")
    @classmethod
    def valid_username(cls, v: str) -> str:
        return normalize_username(v)

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
            raise ValueError("Password must contain at least one letter and one number")
        return v


class UserLogin(BaseModel):
    """Sign in with either the email or the username. `email` and `username` are also
    accepted as the field name."""
    identifier: str = Field(min_length=1, max_length=255,
                            validation_alias=AliasChoices("identifier", "email", "username"))
    password: str

    @property
    def is_email(self) -> bool:
        return "@" in self.identifier


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    username: str | None
    full_name: str | None
    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def mark_utc(cls, v: datetime) -> datetime:
        return to_utc(v)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Measurements ----------
class MeasurementCreate(BaseModel):
    metric: MetricName
    value: float = Field(allow_inf_nan=False)
    unit: str = Field(min_length=1, max_length=16)
    timestamp: datetime | None = None  # defaults to "now" on the server if omitted

    @field_validator("metric", mode="before")
    @classmethod
    def normalize_metric(cls, v):
        # "Heart Rate" / "heart-rate" -> "heart_rate"
        if isinstance(v, str):
            v = re.sub(r"[^a-z0-9]+", "_", v.strip().lower()).strip("_")
        return v

    @field_validator("unit", mode="before")
    @classmethod
    def strip_unit(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("timestamp")
    @classmethod
    def check_timestamp(cls, v: datetime | None) -> datetime | None:
        if v is None:
            return None
        v = to_utc(v)
        if v > datetime.now(timezone.utc) + FUTURE_TOLERANCE:
            raise ValueError("Timestamp cannot be in the future")
        return v


class MeasurementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    metric: str
    value: float
    unit: str
    timestamp: datetime
    flag_reason: str | None = None  # set when the value is outside the normal range
    source: str | None = None       # None = typed in / simulated, "withings" = from a Withings account

    @field_validator("timestamp")
    @classmethod
    def mark_utc(cls, v: datetime) -> datetime:
        # SQLite returns naive datetimes; tag them as UTC so JSON ends in "Z"/"+00:00".
        return to_utc(v)


class ImportRowError(BaseModel):
    line: int
    error: str


class ImportSummary(BaseModel):
    filename: str | None
    rows_imported: int
    rows_failed: int
    measurements_created: int
    errors: list[ImportRowError]  # first 20 failed rows, so the UI can show what went wrong

class SyncSummary(BaseModel):
    synced: int                         # how many readings were saved
    metrics: list[str]                  # distinct metrics in this sync, e.g. ["bmi", "heart_rate"]
    measurements: list[MeasurementOut]  # the saved rows (with ids), newest data for the UI
    flagged: int = 0                    # how many of them are outside the normal range


class InsightOut(BaseModel):
    """One insight from insights.py. The frontend turns `key` + `params` into text."""
    type: str                                   # weight_trend | bmi | resting_hr | blood_pressure | consistency | need_data
    severity: str                               # doctor | caution | info | good
    key: str                                    # translation key, e.g. "insight.weight.down"
    params: dict[str, float | int | str] = {}   # numbers used in the message


# ---------- Profile ----------
Sex = Literal["male", "female"]


class ProfileUpdate(BaseModel):
    """PUT /profile. All optional; a missing field is cleared."""
    height_cm: float | None = Field(default=None, ge=50, le=250, allow_inf_nan=False)
    age: int | None = Field(default=None, ge=2, le=120)
    sex: Sex | None = None


class ProfileOut(BaseModel):
    height_cm: float | None
    age: int | None
    sex: Sex | None


# ---------- Connected devices (cloud OAuth, e.g. Withings) ----------
class DeviceStatus(BaseModel):
    provider: str                 # "withings"
    configured: bool              # the server has this provider's client ID + secret
    connected: bool
    connected_at: datetime | None = None
    last_sync_at: datetime | None = None

    @field_validator("connected_at", "last_sync_at")
    @classmethod
    def mark_utc(cls, v: datetime | None) -> datetime | None:
        return to_utc(v) if v else v


class DeviceConnectOut(BaseModel):
    url: str                      # send the browser here to sign in with the provider


class DeviceSyncOut(BaseModel):
    synced: int                   # new readings saved
    skipped: int                  # already saved before (or not usable)
    flagged: int                  # saved but outside the normal range
    metrics: list[str]
