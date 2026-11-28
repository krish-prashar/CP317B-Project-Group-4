"""Unit tests for insights.py (no database or server needed)."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from insights import compute_insights

NOW = datetime(2026, 11, 27, 12, 0, tzinfo=timezone.utc)
FULL = {"height_cm": 178, "age": 35, "sex": "male"}   # a complete profile (no "fill in your profile" prompt)


@dataclass
class R:  # a reading, shaped like models.Measurement
    metric: str
    value: float
    unit: str
    timestamp: datetime


def days_ago(d, hour=7):
    return (NOW - timedelta(days=d)).replace(hour=hour, minute=0)


def daily(metric, unit, values, hour=7):
    """values[0] is 0 days ago (today), values[1] yesterday, ..."""
    return [R(metric, v, unit, days_ago(i, hour)) for i, v in enumerate(values)]


def by_type(insights):
    return {i["type"]: i for i in insights}


# ---------- weight ----------
def test_weight_down_uses_weekly_averages():
    # 30 days, losing 0.05 kg/day: newest 78.0, oldest 79.45
    data = daily("weight", "kg", [78.0 + 0.05 * i for i in range(30)])
    w = by_type(compute_insights(data, NOW))["weight_trend"]
    assert w["key"] == "insight.weight.down"
    assert 1.0 <= w["params"]["change"] <= 1.3   # first-week avg vs last-week avg
    assert w["params"]["days"] == 29


def test_weight_up_and_pounds_converted():
    data = daily("weight", "lb", [176.0 - 0.2 * i for i in range(30)])   # gaining
    w = by_type(compute_insights(data, NOW))["weight_trend"]
    assert w["key"] == "insight.weight.up"
    assert 78 < w["params"]["avg"] < 80        # reported in kg


def test_weight_stable_is_good():
    data = daily("weight", "kg", [78.0, 78.2, 77.9, 78.1] * 5)
    w = by_type(compute_insights(data, NOW))["weight_trend"]
    assert (w["key"], w["severity"]) == ("insight.weight.stable", "good")


def test_weight_needs_enough_data():
    data = daily("weight", "kg", [78.0, 78.5, 79.0])          # only 3 readings over 2 days
    assert "weight_trend" not in by_type(compute_insights(data, NOW))


# ---------- BMI ----------
def test_bmi_categories():
    cases = {17.9: "insight.bmi.under", 22.0: "insight.bmi.healthy",
             24.9: "insight.bmi.healthy", 27.0: "insight.bmi.over", 31.0: "insight.bmi.obese"}
    for bmi, key in cases.items():
        assert by_type(compute_insights([R("bmi", bmi, "kg/m²", NOW)], NOW))["bmi"]["key"] == key


def test_bmi_uses_latest_reading():
    data = [R("bmi", 31.0, "kg/m²", days_ago(40)), R("bmi", 24.0, "kg/m²", days_ago(1))]
    assert by_type(compute_insights(data, NOW))["bmi"]["key"] == "insight.bmi.healthy"


# ---------- resting heart rate ----------
def test_resting_hr_is_daily_minimum_and_compared_with_baseline():
    morning = daily("heart_rate", "bpm", [60] * 7 + [66] * 21)            # dropped by 6
    afternoon = daily("heart_rate", "bpm", [85] * 28, hour=15)            # ignored (not the minimum)
    hr = by_type(compute_insights(morning + afternoon, NOW))["resting_hr"]
    assert hr["key"] == "insight.hr.down"
    assert hr["params"] == {"now": 60, "before": 66, "diff": 6}


def test_resting_hr_rising_is_caution():
    data = daily("heart_rate", "bpm", [72] * 7 + [64] * 21)
    hr = by_type(compute_insights(data, NOW))["resting_hr"]
    assert (hr["key"], hr["severity"]) == ("insight.hr.up", "caution")


def test_resting_hr_without_baseline_reports_current_only():
    data = daily("heart_rate", "bpm", [62] * 5)
    assert by_type(compute_insights(data, NOW))["resting_hr"]["key"] == "insight.hr.current"


def test_very_high_resting_hr_says_see_a_doctor():
    data = daily("heart_rate", "bpm", [105] * 7)
    hr = by_type(compute_insights(data, NOW))["resting_hr"]
    assert (hr["key"], hr["severity"]) == ("insight.hr.high", "doctor")


# ---------- blood pressure ----------
def bp(sys_vals, dia_vals):
    return daily("blood_pressure_systolic", "mmHg", sys_vals) + daily("blood_pressure_diastolic", "mmHg", dia_vals)


def test_bp_categories():
    cases = [((115, 75), "insight.bp.normal", "good"),
             ((124, 78), "insight.bp.elevated", "caution"),
             ((134, 82), "insight.bp.stage1", "caution"),
             ((118, 84), "insight.bp.stage1", "caution"),      # diastolic alone can raise the category
             ((145, 92), "insight.bp.stage2", "doctor")]
    for (s, d), key, sev in cases:
        got = by_type(compute_insights(bp([s] * 5, [d] * 5), NOW))["blood_pressure"]
        assert (got["key"], got["severity"]) == (key, sev), (s, d)


def test_bp_average_of_last_week_only():
    data = bp([118] * 7 + [150] * 10, [76] * 7 + [95] * 10)      # old high readings are outside the week
    got = by_type(compute_insights(data, NOW))["blood_pressure"]
    assert got["key"] == "insight.bp.normal"
    assert got["params"]["count"] == 7


def test_single_crisis_reading_overrides_average():
    data = bp([185] + [118] * 6, [100] + [76] * 6)
    assert by_type(compute_insights(data, NOW))["blood_pressure"]["key"] == "insight.bp.crisis"


# ---------- consistency + ordering ----------
def test_gap_reminder_after_three_days():
    data = [R("weight", 78.0, "kg", days_ago(5))]
    gap = by_type(compute_insights(data, NOW))["consistency"]
    assert gap["params"]["days"] == 5


def test_no_reminder_when_recent():
    data = [R("weight", 78.0, "kg", days_ago(1))]
    assert "consistency" not in by_type(compute_insights(data, NOW))


def test_no_readings_asks_for_data_and_shows_healthy_weight_from_profile():
    assert [i["key"] for i in compute_insights([], NOW, FULL)] == ["insight.healthyWeight.range", "insight.needData"]


def test_no_data_and_no_profile_also_asks_for_profile():
    assert [i["key"] for i in compute_insights([], NOW)] == ["insight.needData", "insight.profile.missing"]


def test_most_important_first():
    data = bp([150] * 5, [95] * 5) + [R("bmi", 22.0, "kg/m²", days_ago(0))]
    severities = [i["severity"] for i in compute_insights(data, NOW, FULL)]
    order = ["doctor", "caution", "info", "good"]
    assert severities[0] == "doctor"
    assert severities == sorted(severities, key=order.index)


# ---------- profile: BMI from height, healthy weight, calories, body fat ----------
def test_bmi_uses_profile_height_and_latest_weight():
    data = [R("weight", 78.4, "kg", days_ago(0)), R("bmi", 30.0, "kg/m²", days_ago(0))]   # scale BMI ignored
    bmi = by_type(compute_insights(data, NOW, FULL))["bmi"]
    assert bmi["params"]["bmi"] == 24.7 and bmi["key"] == "insight.bmi.healthy"


def test_under_18_gets_growth_chart_note_not_adult_categories():
    data = [R("weight", 50, "kg", days_ago(0))]
    found = by_type(compute_insights(data, NOW, {"height_cm": 160, "age": 15, "sex": "female"}))
    assert found["bmi"]["key"] == "insight.bmi.child"
    assert "healthy_weight" not in found and "calories" not in found


def test_healthy_weight_range_for_height():
    hw = by_type(compute_insights([R("weight", 78.4, "kg", days_ago(0))], NOW, FULL))["healthy_weight"]
    assert hw["key"] == "insight.healthyWeight.within"
    assert (hw["params"]["lo"], hw["params"]["hi"]) == (58.6, 78.9)      # 18.5 and 24.9 x 1.78²


def test_healthy_weight_above_and_below():
    above = by_type(compute_insights([R("weight", 85, "kg", days_ago(0))], NOW, FULL))["healthy_weight"]
    assert above["key"] == "insight.healthyWeight.above" and above["params"]["diff"] == 6.1
    below = by_type(compute_insights([R("weight", 55, "kg", days_ago(0))], NOW, FULL))["healthy_weight"]
    assert (below["key"], below["severity"]) == ("insight.healthyWeight.below", "caution")


def test_healthy_weight_range_without_any_weight():
    hw = by_type(compute_insights([], NOW, FULL))["healthy_weight"]
    assert hw["key"] == "insight.healthyWeight.range"


def test_daily_calories_mifflin_st_jeor():
    # man, 78.4 kg, 178 cm, 35: BMR = 784 + 1112.5 - 175 + 5 = 1726.5
    cal = by_type(compute_insights([R("weight", 78.4, "kg", days_ago(0))], NOW, FULL))["calories"]
    assert cal["key"] == "insight.calories.maintain"
    assert cal["params"] == {"bmr": 1730, "low": 2070, "high": 2680}


def test_daily_calories_female_and_weight_loss_advice():
    # woman, 80 kg, 165 cm, 40: BMR = 800 + 1031.25 - 200 - 161 = 1470.25; BMI 29.4
    cal = by_type(compute_insights([R("weight", 80, "kg", days_ago(0))], NOW,
                                   {"height_cm": 165, "age": 40, "sex": "female"}))["calories"]
    assert cal["key"] == "insight.calories.lose" and cal["params"]["bmr"] == 1470


def test_calories_need_full_profile():
    found = by_type(compute_insights([R("weight", 78, "kg", days_ago(0))], NOW, {"height_cm": 178}))
    assert "calories" not in found and "profile" in found


def test_body_fat_ranges_depend_on_age_and_sex():
    bf = [R("body_fat", 22.0, "%", days_ago(0))]
    young_man = by_type(compute_insights(bf, NOW, FULL))["body_fat"]
    older_man = by_type(compute_insights(bf, NOW, {**FULL, "age": 50}))["body_fat"]
    woman = by_type(compute_insights(bf, NOW, {**FULL, "sex": "female"}))["body_fat"]
    assert young_man["key"] == "insight.bodyFat.high"      # 20-39 men: healthy 8-20
    assert older_man["key"] == "insight.bodyFat.high"      # 40-59 men: healthy 11-22 (22 is the top)
    assert woman["key"] == "insight.bodyFat.healthy"       # 20-39 women: healthy 21-33
    assert by_type(compute_insights([R("body_fat", 26, "%", days_ago(0))], NOW, FULL))["body_fat"]["key"] == "insight.bodyFat.veryHigh"
    assert by_type(compute_insights([R("body_fat", 6, "%", days_ago(0))], NOW, FULL))["body_fat"]["key"] == "insight.bodyFat.low"


def test_complete_profile_has_no_prompt():
    assert "profile" not in by_type(compute_insights([R("weight", 78, "kg", days_ago(0))], NOW, FULL))
