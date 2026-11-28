
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean

SEVERITY_ORDER = {"doctor": 0, "caution": 1, "info": 2, "good": 3}
LB_TO_KG = 0.45359237

# Minimum data before a trend is reported (avoids "trends" built from 2 readings).
WEIGHT_WINDOW_DAYS = 30
WEIGHT_MIN_READINGS = 4
WEIGHT_MIN_SPAN_DAYS = 14
WEIGHT_STABLE_KG = 0.5            # changes smaller than this count as "stable"
HR_RECENT_DAYS = 7
HR_BASELINE_DAYS = 21             # the 3 weeks before the recent week
HR_MIN_DAYS = 3                   # days with readings needed in each period
BP_WINDOW_DAYS = 7
NO_DATA_REMINDER_DAYS = 3


def _utc(ts: datetime) -> datetime:
    """SQLite gives back naive datetimes; they are UTC."""
    return ts.replace(tzinfo=timezone.utc) if ts.tzinfo is None else ts.astimezone(timezone.utc)


def _r(x: float, dp: int = 1) -> float:
    return round(x + 0.0, dp)     # + 0.0 turns -0.0 into 0.0


def _insight(kind: str, severity: str, key: str, **params) -> dict:
    return {"type": kind, "severity": severity, "key": key, "params": params}


def _readings(measurements, metric: str, units: dict[str, float]):
    """[(timestamp, value)] for one metric, converted to the first unit in `units`
    (e.g. weight in lb -> kg). Readings in other units are skipped. Oldest first."""
    out = []
    for m in measurements:
        if m.metric == metric and m.unit in units:
            out.append((_utc(m.timestamp), m.value * units[m.unit]))
    return sorted(out)


# ---------- 1. Weight trend ----------
def weight_trend(measurements) -> dict | None:
    """Compare the average of the first week with the average of the last week in the
    latest 30 days of weigh-ins (weekly averages smooth out day-to-day wobble)."""
    pts = _readings(measurements, "weight", {"kg": 1.0, "lb": LB_TO_KG})
    if not pts:
        return None
    latest = pts[-1][0]
    pts = [p for p in pts if p[0] >= latest - timedelta(days=WEIGHT_WINDOW_DAYS)]
    span_days = (latest - pts[0][0]).total_seconds() / 86400
    if len(pts) < WEIGHT_MIN_READINGS or span_days < WEIGHT_MIN_SPAN_DAYS:
        return None

    first_end = pts[0][0] + timedelta(days=7)
    last_start = latest - timedelta(days=7)
    first = [v for t, v in pts if t <= first_end]
    last = [v for t, v in pts if t >= last_start]
    start_avg, end_avg = mean(first), mean(last)
    change = end_avg - start_avg
    days = round(span_days)
    per_week = abs(change) / span_days * 7

    params = dict(days=days, avg=_r(end_avg), change=_r(abs(change)), per_week=_r(per_week))
    if abs(change) < WEIGHT_STABLE_KG:
        return _insight("weight_trend", "good", "insight.weight.stable", **params)
    if change < 0:
        return _insight("weight_trend", "info", "insight.weight.down", **params)
    return _insight("weight_trend", "info", "insight.weight.up", **params)


def _latest_weight_kg(measurements) -> float | None:
    pts = _readings(measurements, "weight", {"kg": 1.0, "lb": LB_TO_KG})
    return pts[-1][1] if pts else None


def _is_adult(profile: dict) -> bool:
    """Adult rules (WHO BMI, calorie formula) only apply from 18. Unknown age: assume adult."""
    return profile.get("age") is None or profile["age"] >= 18


# ---------- 2. BMI category (WHO) ----------
def bmi_category(measurements, profile: dict | None = None) -> dict | None:
    """BMI from the profile height + latest weight when both exist (most accurate for this
    user), otherwise the latest BMI reading from a scale."""
    profile = profile or {}
    height, weight = profile.get("height_cm"), _latest_weight_kg(measurements)
    if height and weight:
        bmi = _r(weight / (height / 100) ** 2)
    else:
        pts = _readings(measurements, "bmi", {"kg/m²": 1.0})
        if not pts:
            return None
        bmi = _r(pts[-1][1])
    if not _is_adult(profile):
        # Under 18, BMI is judged with age-and-sex growth charts, not the adult categories.
        return _insight("bmi", "info", "insight.bmi.child", bmi=bmi)
    if bmi < 18.5:
        return _insight("bmi", "caution", "insight.bmi.under", bmi=bmi)
    if bmi < 25:
        return _insight("bmi", "good", "insight.bmi.healthy", bmi=bmi)
    if bmi < 30:
        return _insight("bmi", "info", "insight.bmi.over", bmi=bmi)
    return _insight("bmi", "caution", "insight.bmi.obese", bmi=bmi)


# ---------- Personal: healthy weight range, calories, body fat ----------
BMI_HEALTHY = (18.5, 24.9)


def healthy_weight(measurements, profile: dict) -> dict | None:
    """Weight range that gives a healthy BMI (18.5–24.9) at the user's height."""
    height = profile.get("height_cm")
    if not height or not _is_adult(profile):
        return None
    m2 = (height / 100) ** 2
    lo, hi = _r(BMI_HEALTHY[0] * m2), _r(BMI_HEALTHY[1] * m2)
    weight = _latest_weight_kg(measurements)
    params = dict(lo=lo, hi=hi, height=round(height))
    if weight is None:
        return _insight("healthy_weight", "info", "insight.healthyWeight.range", **params)
    params["weight"] = _r(weight)
    if weight > hi:
        return _insight("healthy_weight", "info", "insight.healthyWeight.above", diff=_r(weight - hi), **params)
    if weight < lo:
        return _insight("healthy_weight", "caution", "insight.healthyWeight.below", diff=_r(lo - weight), **params)
    return _insight("healthy_weight", "good", "insight.healthyWeight.within", **params)


def daily_calories(measurements, profile: dict) -> dict | None:
    """Mifflin–St Jeor resting energy (BMR), then x1.2 (little exercise) to x1.55
    (exercise 3–5 days a week) for the calories that keep weight stable."""
    height, age, sex = profile.get("height_cm"), profile.get("age"), profile.get("sex")
    weight = _latest_weight_kg(measurements)
    if not (height and age and sex and weight) or age < 18:
        return None
    bmr = 10 * weight + 6.25 * height - 5 * age + (5 if sex == "male" else -161)
    r10 = lambda x: int(round(x / 10) * 10)
    params = dict(bmr=r10(bmr), low=r10(bmr * 1.2), high=r10(bmr * 1.55))
    bmi = weight / (height / 100) ** 2
    if bmi >= 25:
        return _insight("calories", "info", "insight.calories.lose", **params)
    if bmi < 18.5:
        return _insight("calories", "info", "insight.calories.gain", **params)
    return _insight("calories", "info", "insight.calories.maintain", **params)


# Healthy body-fat % by sex and age (Gallagher et al. 2000):
# (from age, lowest healthy, top of healthy range, start of "obese" range)
BODY_FAT_RANGES = {
    "male":   [(20, 8, 20, 25), (40, 11, 22, 28), (60, 13, 25, 30)],
    "female": [(20, 21, 33, 39), (40, 23, 34, 40), (60, 24, 36, 42)],
}


def body_fat(measurements, profile: dict) -> dict | None:
    age, sex = profile.get("age"), profile.get("sex")
    pts = _readings(measurements, "body_fat", {"%": 1.0})
    if not pts or not age or sex not in BODY_FAT_RANGES or age < 20:
        return None
    _, lo, hi, obese = [row for row in BODY_FAT_RANGES[sex] if age >= row[0]][-1]
    bf = _r(pts[-1][1])
    params = dict(bf=bf, lo=lo, hi=hi)
    if bf < lo:
        return _insight("body_fat", "caution", "insight.bodyFat.low", **params)
    if bf < hi:
        return _insight("body_fat", "good", "insight.bodyFat.healthy", **params)
    if bf < obese:
        return _insight("body_fat", "info", "insight.bodyFat.high", **params)
    return _insight("body_fat", "caution", "insight.bodyFat.veryHigh", **params)


def profile_prompt(profile: dict) -> dict | None:
    if all(profile.get(k) for k in ("height_cm", "age", "sex")):
        return None
    return _insight("profile", "info", "insight.profile.missing")


# ---------- 3. Resting heart rate ----------
def resting_heart_rate(measurements) -> dict | None:
    """Resting HR = the lowest reading of each day (usually the morning one).
    Compare the last 7 days with the 3 weeks before."""
    pts = _readings(measurements, "heart_rate", {"bpm": 1.0})
    if not pts:
        return None
    latest = pts[-1][0]
    daily_min: dict = defaultdict(lambda: float("inf"))
    for t, v in pts:
        daily_min[t.date()] = min(daily_min[t.date()], v)

    recent_from = latest.date() - timedelta(days=HR_RECENT_DAYS - 1)
    base_from = recent_from - timedelta(days=HR_BASELINE_DAYS)
    recent = [v for d, v in daily_min.items() if d >= recent_from]
    base = [v for d, v in daily_min.items() if base_from <= d < recent_from]
    if len(recent) < HR_MIN_DAYS:
        return None

    now_avg = mean(recent)
    if now_avg > 100:   # resting HR above 100 bpm (tachycardia range)
        return _insight("resting_hr", "doctor", "insight.hr.high", now=round(now_avg))
    if len(base) < HR_MIN_DAYS:
        return _insight("resting_hr", "info", "insight.hr.current", now=round(now_avg))

    before_avg = mean(base)
    diff = now_avg - before_avg
    params = dict(now=round(now_avg), before=round(before_avg), diff=round(abs(diff)))
    if diff <= -3:
        return _insight("resting_hr", "good", "insight.hr.down", **params)
    if diff >= 5:
        return _insight("resting_hr", "caution", "insight.hr.up", **params)
    return _insight("resting_hr", "good", "insight.hr.stable", **params)


# ---------- 4. Blood pressure (AHA categories) ----------
def blood_pressure(measurements) -> dict | None:
    sys_pts = _readings(measurements, "blood_pressure_systolic", {"mmHg": 1.0})
    dia_pts = _readings(measurements, "blood_pressure_diastolic", {"mmHg": 1.0})
    if not sys_pts or not dia_pts:
        return None

    # A single reading in the crisis range matters more than any average.
    last_sys, last_dia = sys_pts[-1][1], dia_pts[-1][1]
    if last_sys > 180 or last_dia > 120:
        return _insight("blood_pressure", "doctor", "insight.bp.crisis", sys=round(last_sys), dia=round(last_dia))

    latest = max(sys_pts[-1][0], dia_pts[-1][0])
    since = latest - timedelta(days=BP_WINDOW_DAYS)      # last 7 days: strictly newer than 7 days before
    recent_sys = [v for t, v in sys_pts if t > since] or [last_sys]
    recent_dia = [v for t, v in dia_pts if t > since] or [last_dia]
    s, d = mean(recent_sys), mean(recent_dia)
    count = len(recent_sys)
    params = dict(sys=round(s), dia=round(d), count=count)

    if s >= 140 or d >= 90:
        return _insight("blood_pressure", "doctor", "insight.bp.stage2", **params)
    if s >= 130 or d >= 80:
        return _insight("blood_pressure", "caution", "insight.bp.stage1", **params)
    if s >= 120:
        return _insight("blood_pressure", "caution", "insight.bp.elevated", **params)
    return _insight("blood_pressure", "good", "insight.bp.normal", **params)


# ---------- 5. Consistency ----------
def consistency(measurements, now: datetime) -> dict | None:
    if not measurements:
        return None
    last = max(_utc(m.timestamp) for m in measurements)
    days = (now - last).days
    if days >= NO_DATA_REMINDER_DAYS:
        return _insight("consistency", "info", "insight.consistency.gap", days=days)
    return None


# ---------- All together ----------
def compute_insights(measurements, now: datetime | None = None, profile: dict | None = None) -> list[dict]:
    """Every insight that has enough data, most important first.
    If nothing can be said yet, a single "add more readings" insight.
    A missing profile adds a prompt to fill it in."""
    now = _utc(now) if now else datetime.now(timezone.utc)
    profile = profile or {}
    found = [
        f for f in (
            weight_trend(measurements),
            bmi_category(measurements, profile),
            healthy_weight(measurements, profile),
            daily_calories(measurements, profile),
            body_fat(measurements, profile),
            resting_heart_rate(measurements),
            blood_pressure(measurements),
            consistency(measurements, now),
        ) if f
    ]
    if not found or not measurements:
        found.append(_insight("need_data", "info", "insight.needData"))
    prompt = profile_prompt(profile)
    if prompt:
        found.append(prompt)
    # Stable sort: within the same severity, keep the order above.
    return sorted(found, key=lambda f: SEVERITY_ORDER[f["severity"]])
