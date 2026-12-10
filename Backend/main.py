"""
main.py — HealthTrack FastAPI app.
Sprint 1: auth, measurements, daily summary, device sync.
Sprint 2: measurement validation + flagging, date-range queries for historical trends.
Run from the backend/ folder:  uvicorn main:app --reload
"""
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Body, Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import func, inspect, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

import models
import schemas
from database import Base, engine, get_db
from insights import compute_insights
from validation import ValidationError, check_measurement, rules_as_dict
import devices
import providers
from providers.common import ProviderError

# ---------- Config ----------
# Set a real secret in production:  export HEALTHTRACK_SECRET_KEY="some-long-random-string"
SECRET_KEY = os.getenv("HEALTHTRACK_SECRET_KEY", "dev-only-change-me-please")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 1 day

BCRYPT_MAX_BYTES = 72  # bcrypt ignores (newer versions reject) anything past 72 bytes
MAX_SYNC_READINGS = 500  # largest batch a device may push in one sync
UNPROCESSABLE = 422  # status name differs between Starlette versions, so use the number

# Frontends allowed to call this API (CORS) and to be returned to after connecting a device.
FRONTEND_ORIGINS = [
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:3000",
    "https://cp317b-project-group-4.onrender.com",
]

# Device brand credentials. Set these on Render -> Environment; never commit a secret.
# Each redirect URI must also be registered in that brand's developer dashboard.
API_URL = os.getenv("HEALTHTRACK_API_URL", "https://healthtrack-ts18.onrender.com")
WITHINGS_CLIENT_ID = os.getenv("WITHINGS_CLIENT_ID", "")
WITHINGS_CLIENT_SECRET = os.getenv("WITHINGS_CLIENT_SECRET", "")
WITHINGS_REDIRECT_URI = os.getenv("WITHINGS_REDIRECT_URI", "")
POLAR_CLIENT_ID = os.getenv("POLAR_CLIENT_ID", "")
POLAR_CLIENT_SECRET = os.getenv("POLAR_CLIENT_SECRET", "")
POLAR_REDIRECT_URI = os.getenv("POLAR_REDIRECT_URI", f"{API_URL}/polar/callback")
GOOGLE_HEALTH_CLIENT_ID = os.getenv("GOOGLE_HEALTH_CLIENT_ID", "")
GOOGLE_HEALTH_CLIENT_SECRET = os.getenv("GOOGLE_HEALTH_CLIENT_SECRET", "")
GOOGLE_HEALTH_REDIRECT_URI = os.getenv("GOOGLE_HEALTH_REDIRECT_URI", f"{API_URL}/google/callback")
DEVICE_SYNC_COOLDOWN = timedelta(seconds=60)   # brands ask apps not to poll too often
bearer_scheme = HTTPBearer(auto_error=False)


# ---------- App ----------
@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)  # creates healthtrack.db + tables on first run
    _add_missing_columns()
    yield


def _add_missing_columns():
    """create_all() does not alter existing tables, so a healthtrack.db created in
    Sprint 1 would be missing columns added later. Add them in place (SQLite only
    needs ALTER TABLE ... ADD COLUMN for a nullable column)."""
    existing = {c["name"] for c in inspect(engine).get_columns("measurements")}
    if "flag_reason" not in existing:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE measurements ADD COLUMN flag_reason VARCHAR(120)"))
    # Users sign in with an email or a username. Databases from the "work ID" version
    # get that column renamed (values lower-cased); older ones get a new column.
    users = {c["name"] for c in inspect(engine).get_columns("users")}
    if "username" not in users:
        with engine.begin() as conn:
            if "work_id" in users:
                conn.execute(text("DROP INDEX IF EXISTS ix_users_work_id"))
                conn.execute(text("ALTER TABLE users RENAME COLUMN work_id TO username"))
                conn.execute(text("UPDATE users SET username = lower(username) WHERE username IS NOT NULL"))
            else:
                conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(32)"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
    # Connected devices: where each reading came from + the device's own ID (no duplicates on re-sync).
    existing = {c["name"] for c in inspect(engine).get_columns("measurements")}
    for name, sql_type in (("source", "VARCHAR(20)"), ("external_id", "VARCHAR(80)")):
        if name not in existing:
            with engine.begin() as conn:
                conn.execute(text(f"ALTER TABLE measurements ADD COLUMN {name} {sql_type}"))
    with engine.begin() as conn:
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_measurements_user_external "
                          "ON measurements (user_id, external_id)"))
    # Profile fields for personalised insights.
    users = {c["name"] for c in inspect(engine).get_columns("users")}
    for name, sql_type in (("height_cm", "FLOAT"), ("birth_year", "INTEGER"), ("sex", "VARCHAR(10)")):
        if name not in users:
            with engine.begin() as conn:
                conn.execute(text(f"ALTER TABLE users ADD COLUMN {name} {sql_type}"))


app = FastAPI(title="HealthTrack API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# ---------- Auth helpers ----------
def _password_bytes(password: str) -> bytes:
    """Encode to UTF-8 and truncate to bcrypt's 72-byte limit.
    Used by BOTH hash and verify so the same bytes are always compared."""
    return password.encode("utf-8")[:BCRYPT_MAX_BYTES]


def hash_password(password: str) -> str:
    hashed = bcrypt.hashpw(_password_bytes(password), bcrypt.gensalt())
    return hashed.decode("utf-8")  # store as text in SQLite


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_password_bytes(plain), hashed.encode("utf-8"))
    except ValueError:
        # Stored hash is malformed / not a bcrypt hash — treat as a failed login.
        return False


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": str(user_id), "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if creds is None:
        raise unauthorized
    try:
        payload = jwt.decode(creds.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload.get("sub"))
    except (JWTError, TypeError, ValueError):
        raise unauthorized

    user = db.get(models.User, user_id)
    if user is None:
        raise unauthorized
    return user


# ---------- Validation helper ----------
def validate_reading(reading: schemas.MeasurementCreate) -> str | None:
    """Apply validation.py rules. Raises 422 for impossible readings and returns the
    flag reason (or None) for readings that can be saved."""
    try:
        return check_measurement(reading.metric, reading.value, reading.unit)
    except ValidationError as exc:
        raise HTTPException(status_code=UNPROCESSABLE, detail=str(exc))


# ---------- Routes ----------
@app.get("/", tags=["health"])
def root():
    return {"status": "ok", "app": "HealthTrack API"}


@app.post("/register", response_model=schemas.Token, status_code=status.HTTP_201_CREATED, tags=["auth"])
def register(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.query(models.User).filter(models.User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")
    if db.query(models.User).filter(models.User.username == payload.username).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken")

    user = models.User(
        email=email,
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Log the user straight in after signing up.
    return schemas.Token(access_token=create_access_token(user.id), user=user)


@app.post("/login", response_model=schemas.Token, tags=["auth"])
def login(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    """Sign in with an email or a username (both case-insensitive). Same error either way,
    so the response doesn't reveal which accounts exist."""
    ident = payload.identifier.strip().lower()
    if payload.is_email:
        lookup = models.User.email == ident
    else:
        lookup = models.User.username == ident
    user = db.query(models.User).filter(lookup).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Incorrect email / username or password")

    return schemas.Token(access_token=create_access_token(user.id), user=user)


@app.get("/me", response_model=schemas.UserOut, tags=["auth"])
def read_me(current_user: models.User = Depends(get_current_user)):
    """Handy for checking a token works; the frontend will use it too."""
    return current_user


# ---------- Metric rules ----------
@app.get("/metrics/rules", tags=["measurements"])
def metric_rules():
    """Units and accepted/normal ranges per metric (validation.py), so the frontend
    warns about the same values the backend flags. No login needed: contains no patient data."""
    return rules_as_dict()


# ---------- Measurements ----------
@app.get("/measurements", response_model=list[schemas.MeasurementOut], tags=["measurements"])
def list_measurements(
    metric: list[str] | None = Query(
        default=None,
        description="Only return these metrics. Repeat for more than one, e.g. ?metric=weight&metric=bmi",
    ),
    start: datetime | None = Query(default=None, description="Only readings taken at or after this time (ISO 8601)"),
    end: datetime | None = Query(default=None, description="Only readings taken at or before this time (ISO 8601)"),
    flagged: bool | None = Query(default=None, description="true = only flagged readings, false = only unflagged"),
    limit: int = Query(default=500, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The current user's measurements, newest first (paginated with limit/offset).
    start/end/metric power the Trends chart (CHART-1: one or more metrics over a date range)."""
    start = schemas.to_utc(start) if start else None
    end = schemas.to_utc(end) if end else None
    if start and end and start > end:
        raise HTTPException(status_code=UNPROCESSABLE, detail="Start date must be before end date")

    stmt = select(models.Measurement).where(models.Measurement.user_id == current_user.id)
    metrics = {m.strip().lower() for m in metric or [] if m.strip()}
    if metrics:
        stmt = stmt.where(models.Measurement.metric.in_(metrics))
    if start:
        stmt = stmt.where(models.Measurement.timestamp >= start)
    if end:
        stmt = stmt.where(models.Measurement.timestamp <= end)
    if flagged is not None:
        flag_col = models.Measurement.flag_reason
        stmt = stmt.where(flag_col.is_not(None) if flagged else flag_col.is_(None))
    stmt = (
        stmt.order_by(models.Measurement.timestamp.desc(), models.Measurement.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return db.scalars(stmt).all()


# ---------- Profile ----------
def profile_of(user: models.User) -> dict:
    """Height, age and sex as the API and insights.py use them. Age comes from the birth year."""
    age = datetime.now(timezone.utc).year - user.birth_year if user.birth_year else None
    return {"height_cm": user.height_cm, "age": age, "sex": user.sex}


@app.get("/profile", response_model=schemas.ProfileOut, tags=["profile"])
def read_profile(current_user: models.User = Depends(get_current_user)):
    return profile_of(current_user)


@app.put("/profile", response_model=schemas.ProfileOut, tags=["profile"])
def update_profile(
    payload: schemas.ProfileUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Save height (cm), age and sex. Every field is optional; leaving one out clears it."""
    current_user.height_cm = payload.height_cm
    current_user.birth_year = datetime.now(timezone.utc).year - payload.age if payload.age is not None else None
    current_user.sex = payload.sex
    db.commit()
    db.refresh(current_user)
    return profile_of(current_user)


# ---------- Insights ----------
INSIGHTS_LOOKBACK_DAYS = 120   # every rule only looks at the last 30 days or less of each metric


@app.get("/insights", response_model=list[schemas.InsightOut], tags=["insights"])
def get_insights(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
   
    since = datetime.now(timezone.utc) - timedelta(days=INSIGHTS_LOOKBACK_DAYS)
    rows = db.scalars(
        select(models.Measurement)
        .where(models.Measurement.user_id == current_user.id, models.Measurement.timestamp >= since)
    ).all()
    return compute_insights(rows, profile=profile_of(current_user))


@app.get("/measurements/latest", response_model=list[schemas.MeasurementOut], tags=["measurements"])
def latest_measurements(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    
    # Number each user's readings per metric, newest = 1 (id breaks timestamp ties).
    ranked = (
        select(
            models.Measurement.id,
            func.row_number()
            .over(
                partition_by=models.Measurement.metric,
                order_by=(models.Measurement.timestamp.desc(), models.Measurement.id.desc()),
            )
            .label("rn"),
        )
        .where(models.Measurement.user_id == current_user.id)
        .subquery()
    )
    stmt = (
        select(models.Measurement)
        .join(ranked, models.Measurement.id == ranked.c.id)
        .where(ranked.c.rn == 1)
        .order_by(models.Measurement.metric)
    )
    return db.scalars(stmt).all()


@app.post(
    "/measurements",
    response_model=schemas.MeasurementOut,
    status_code=status.HTTP_201_CREATED,
    tags=["measurements"],
)
def create_measurement(
    payload: schemas.MeasurementCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
   
    flag_reason = validate_reading(payload)
    measurement = models.Measurement(
        user_id=current_user.id,
        metric=payload.metric,
        value=payload.value,
        unit=payload.unit,
        timestamp=payload.timestamp or datetime.now(timezone.utc),
        flag_reason=flag_reason,
    )
    db.add(measurement)
    db.commit()
    db.refresh(measurement)
    return measurement


@app.post(
    "/measurements/sync-device",
    response_model=schemas.SyncSummary,
    status_code=status.HTTP_201_CREATED,
    tags=["measurements"],
)
def sync_device(
    readings: list[schemas.MeasurementCreate] = Body(
        ...,
        min_length=1,
        max_length=MAX_SYNC_READINGS,
        description="JSON array of readings pushed by a smart scale / watch",
    ),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    
    flags: list[str | None] = []
    problems: list[str] = []
    for i, reading in enumerate(readings, start=1):
        try:
            flags.append(check_measurement(reading.metric, reading.value, reading.unit))
        except ValidationError as exc:
            problems.append(f"Reading {i}: {exc}")
    if problems:
        raise HTTPException(
            status_code=UNPROCESSABLE,
            detail="No readings were saved. " + " ".join(problems),
        )

    now = datetime.now(timezone.utc)
    saved: list[models.Measurement] = []

    try:
        for reading, flag_reason in zip(readings, flags):
            measurement = models.Measurement(
                user_id=current_user.id,
                metric=reading.metric,
                value=reading.value,
                unit=reading.unit,
                timestamp=reading.timestamp or now,
                flag_reason=flag_reason,
            )
            db.add(measurement)
            saved.append(measurement)
        db.commit()  # one transaction: the whole batch is saved, or none of it
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not save readings")

    for measurement in saved:
        db.refresh(measurement)

    return schemas.SyncSummary(
        synced=len(saved),
        metrics=sorted({m.metric for m in saved}),
        measurements=saved,
        flagged=sum(1 for m in saved if m.flag_reason),
    )


# ---------- Connected devices: Withings, Polar, Fitbit / Pixel Watch (cloud OAuth 2.0) ----------
# Flow (same for every brand): the app asks /devices/<brand>/connect for a sign-in link -> the
# user signs in on the brand's site -> the brand sends them to /<brand>/callback with a one-time
# code -> we swap it for tokens (stored encrypted) -> /devices/<brand>/sync pulls new readings.
# Each brand's API details live in providers/<brand>.py.
def _provider(name: str):
    module = providers.ALL.get(name)
    if module is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown device brand")
    return module


def _credentials(module) -> tuple[str, str, str]:
    """(client ID, client secret, redirect URI) from the settings above, e.g. POLAR_CLIENT_ID."""
    settings = globals()
    return tuple(settings.get(f"{module.ENV}_{part}", "") for part in ("CLIENT_ID", "CLIENT_SECRET", "REDIRECT_URI"))


def _configured(module) -> bool:
    return all(_credentials(module))


def _require_configured(module):
    if not _configured(module):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail=f"{module.LABEL} is not set up on this server yet")


def _connection(db: Session, user_id: int, provider: str) -> models.DeviceConnection | None:
    return db.scalar(select(models.DeviceConnection).where(
        models.DeviceConnection.user_id == user_id, models.DeviceConnection.provider == provider))


def _save_tokens(conn: models.DeviceConnection, tokens: dict) -> None:
    conn.access_token = devices.encrypt_token(tokens["access_token"], SECRET_KEY)
    if tokens.get("refresh_token") or conn.refresh_token is None:   # some brands only send it once (or never)
        conn.refresh_token = devices.encrypt_token(tokens.get("refresh_token") or "", SECRET_KEY)
    conn.expires_at = datetime.now(timezone.utc) + timedelta(seconds=tokens["expires_in"])


def _back_to_app(provider: str, return_to: str, outcome: str) -> RedirectResponse:
    base = return_to if return_to in FRONTEND_ORIGINS else FRONTEND_ORIGINS[0]
    return RedirectResponse(f"{base}/?{provider}={outcome}", status_code=status.HTTP_303_SEE_OTHER)


@app.get("/devices", response_model=list[schemas.DeviceStatus], tags=["devices"])
def list_devices(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every supported brand: whether the server is set up for it and whether this user connected it."""
    out = []
    for name, module in providers.ALL.items():
        conn = _connection(db, current_user.id, name)
        out.append(schemas.DeviceStatus(
            provider=name,
            configured=_configured(module),
            connected=conn is not None,
            connected_at=conn.connected_at if conn else None,
            last_sync_at=conn.last_sync_at if conn else None,
        ))
    return out


@app.get("/devices/{provider}/connect", response_model=schemas.DeviceConnectOut, tags=["devices"])
def device_connect(
    provider: str,
    return_to: str = Query(default=FRONTEND_ORIGINS[0], description="Frontend address to come back to"),
    demo: bool = Query(default=False, description="Withings only: sign in as the demo user (no device needed)"),
    current_user: models.User = Depends(get_current_user),
):
    """Sign-in link for a brand. The signed `state` remembers who asked and where to return."""
    module = _provider(provider)
    _require_configured(module)
    if return_to not in FRONTEND_ORIGINS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown frontend address")
    client_id, _, redirect_uri = _credentials(module)
    state = devices.make_state(current_user.id, provider, return_to, SECRET_KEY, ALGORITHM)
    return {"url": module.authorize_url(client_id, redirect_uri, state, demo=demo and module.SUPPORTS_DEMO)}


def _device_callback(provider: str, code: str | None, state: str | None, error: str | None, db: Session):
    """The brand sends the user back here after sign-in. Without any parameters it just answers
    200, which is what some dashboards' URL checks need."""
    if not code and not state and not error:
        return {"status": "ok", "app": "HealthTrack API"}
    module = providers.ALL[provider]
    info = devices.read_state(state or "", provider, SECRET_KEY, ALGORITHM)
    if info is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"This {module.LABEL} sign-in link has expired or is invalid. Start again from HealthTrack.")
    if error or not code:                       # the user clicked "Cancel" / "Deny"
        return _back_to_app(provider, info["return_to"], "denied")
    user = db.get(models.User, info["user_id"])
    if user is None or not _configured(module):
        return _back_to_app(provider, info["return_to"], "error")
    client_id, client_secret, redirect_uri = _credentials(module)
    try:
        tokens = module.exchange_code(client_id, client_secret, code, redirect_uri)
        if hasattr(module, "after_connect"):    # e.g. Polar: register the user before data is shared
            module.after_connect(tokens["access_token"], tokens, user.id)
    except ProviderError:
        return _back_to_app(provider, info["return_to"], "error")

    conn = _connection(db, user.id, provider)
    if conn is None:
        conn = models.DeviceConnection(user_id=user.id, provider=provider)
        db.add(conn)
    userid = tokens.get("userid") or None
    if userid is None or conn.external_user_id != userid:   # new (or unknown) account: sync from scratch
        conn.last_update = None
        conn.last_sync_at = None
    conn.external_user_id = userid
    conn.connected_at = datetime.now(timezone.utc)
    _save_tokens(conn, tokens)
    db.commit()
    return _back_to_app(provider, info["return_to"], "connected")


def _register_callback(provider: str):
    def callback(code: str | None = None, state: str | None = None, error: str | None = None,
                 db: Session = Depends(get_db)):
        return _device_callback(provider, code, state, error, db)
    callback.__name__ = f"{provider}_callback"
    app.add_api_route(f"/{provider}/callback", callback, methods=["GET", "HEAD", "POST"], tags=["devices"])


for _name in providers.ALL:                     # /withings/callback, /polar/callback, /google/callback
    _register_callback(_name)


def _drop_connection(db: Session, conn: models.DeviceConnection, label: str):
    db.delete(conn)
    db.commit()
    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Please connect {label} again")


@app.post("/devices/{provider}/sync", response_model=schemas.DeviceSyncOut, tags=["devices"])
def device_sync(provider: str, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Pull readings added on the brand's account since the last sync. Already-saved readings are
    skipped, out-of-range ones are saved and flagged, impossible ones are skipped."""
    module = _provider(provider)
    _require_configured(module)
    conn = _connection(db, current_user.id, provider)
    if conn is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{module.LABEL} is not connected")
    now = datetime.now(timezone.utc)
    if conn.last_sync_at and now - schemas.to_utc(conn.last_sync_at) < DEVICE_SYNC_COOLDOWN:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail=f"Please wait a minute between {module.LABEL} syncs")

    access = devices.decrypt_token(conn.access_token, SECRET_KEY)
    refresh = devices.decrypt_token(conn.refresh_token, SECRET_KEY)
    if access is None or refresh is None:       # secret key changed: the saved tokens are unusable
        _drop_connection(db, conn, module.LABEL)

    client_id, client_secret, _ = _credentials(module)
    try:
        if schemas.to_utc(conn.expires_at) <= now + timedelta(seconds=60):
            tokens = module.refresh_tokens(client_id, client_secret, refresh)
            _save_tokens(conn, tokens)
            db.commit()                         # keep the new refresh token even if the fetch fails
            access = tokens["access_token"]
        readings, heights, marker = module.fetch_readings(access, conn.last_update, now)
    except ProviderError as exc:
        if exc.reconnect:                       # expired or revoked sign-in
            _drop_connection(db, conn, module.LABEL)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    if heights and not current_user.height_cm:  # fill in the profile height from the device
        current_user.height_cm = max(heights)[1]
    readings += module.bmi_readings(readings, current_user.height_cm)

    ids = [r["external_id"] for r in readings]
    existing = set(db.scalars(select(models.Measurement.external_id).where(
        models.Measurement.user_id == current_user.id, models.Measurement.external_id.in_(ids)))) if ids else set()
    saved: list[models.Measurement] = []
    skipped = 0
    for r in readings:
        if r["external_id"] in existing:
            skipped += 1
            continue
        try:
            flag_reason = check_measurement(r["metric"], r["value"], r["unit"])
        except ValidationError:
            skipped += 1
            continue
        existing.add(r["external_id"])
        m = models.Measurement(
            user_id=current_user.id, metric=r["metric"], value=r["value"], unit=r["unit"],
            timestamp=r["timestamp"], flag_reason=flag_reason,
            source=provider, external_id=r["external_id"],
        )
        db.add(m)
        saved.append(m)

    conn.last_update = marker or conn.last_update
    conn.last_sync_at = now
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not save readings")

    return schemas.DeviceSyncOut(
        synced=len(saved),
        skipped=skipped,
        flagged=sum(1 for m in saved if m.flag_reason),
        metrics=sorted({m.metric for m in saved}),
    )


@app.delete("/devices/{provider}", status_code=status.HTTP_204_NO_CONTENT, tags=["devices"])
def device_disconnect(provider: str, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Forget the brand's connection (tokens). Readings already imported are kept."""
    _provider(provider)
    conn = _connection(db, current_user.id, provider)
    if conn is not None:
        db.delete(conn)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
