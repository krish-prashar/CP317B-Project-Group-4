"""
models.py — SQLAlchemy ORM tables: users and measurements.
"""
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # Users sign in with either their email or their username.
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    # Chosen at sign-up, stored lower-case (so sign-in is case-insensitive). Nullable only so
    # that accounts created before this column existed can still sign in with their email.
    username: Mapped[str | None] = mapped_column(String(32), unique=True, index=True, nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Optional profile, used to personalise insights (BMI from height, calorie needs, body-fat ranges).
    height_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    birth_year: Mapped[int | None] = mapped_column(Integer, nullable=True)   # stored instead of age, so age stays current
    sex: Mapped[str | None] = mapped_column(String(10), nullable=True)       # "male" | "female"
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    measurements: Mapped[list["Measurement"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan"
    )


class Measurement(Base):
    __tablename__ = "measurements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    metric: Mapped[str] = mapped_column(String(32), nullable=False)   # see validation.METRIC_RULES
    value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(16), nullable=False)     # kg, lb, %, bpm, kg/m², mmHg, ...
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    # Set when the value is outside the normal range for its metric (see validation.py).
    # NULL means the reading passed every check.
    flag_reason: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Where the reading came from: None = typed in / simulated sync, "withings" = Withings account.
    source: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # The device's own ID for the reading ("withings:<group>:<type>"), so a re-sync never duplicates it.
    external_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    owner: Mapped["User"] = relationship(back_populates="measurements")

    __table_args__ = (
        # Speeds up the dashboard query: "latest value of each metric for this user".
        Index("ix_measurements_user_metric_time", "user_id", "metric", "timestamp"),
        # Each device reading is stored once per user (NULLs, i.e. manual readings, are not limited).
        Index("ix_measurements_user_external", "user_id", "external_id", unique=True),
    )


class DeviceConnection(Base):
    """A user's connected cloud device account (e.g. Withings). Tokens are stored encrypted."""
    __tablename__ = "device_connections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)          # "withings"
    external_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    access_token: Mapped[str] = mapped_column(Text, nullable=False)            # encrypted (devices.py)
    refresh_token: Mapped[str] = mapped_column(Text, nullable=False)           # encrypted (devices.py)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_update: Mapped[int | None] = mapped_column(Integer, nullable=True)    # provider's "updated since" marker
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    connected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (UniqueConstraint("user_id", "provider", name="uq_device_user_provider"),)