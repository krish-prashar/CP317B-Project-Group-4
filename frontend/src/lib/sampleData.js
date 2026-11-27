// Simulated smart scale / watch / blood-pressure cuff readings (no real device yet).
// Values vary like real readings and stay inside the normal ranges in
// Backend/validation.py, except a couple of deliberate spikes in the history
// so the "flagged" feature has something to show.

const HEIGHT_M = 1.78;               // used to work out BMI from weight
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const round = (n, dp = 0) => Math.round(n * 10 ** dp) / 10 ** dp;
const iso = d => d.toISOString();

/** Scale: weight, BMI (from weight) and body fat, all taken at the same moment. */
function scaleReadings(weightKg, at, bodyFatPct = rand(17.8, 19.4)) {
  const weight = round(weightKg, 1);
  return [
    { metric: "weight",   value: weight,                           unit: "kg",    timestamp: iso(at) },
    { metric: "bmi",      value: round(weight / HEIGHT_M ** 2, 1), unit: "kg/m²", timestamp: iso(at) },
    { metric: "body_fat", value: round(bodyFatPct, 1),             unit: "%",     timestamp: iso(at) },
  ];
}

/** Blood-pressure cuff: systolic + diastolic together. */
function bpReadings(at) {
  return [
    { metric: "blood_pressure_systolic",  value: Math.round(rand(112, 128)), unit: "mmHg", timestamp: iso(at) },
    { metric: "blood_pressure_diastolic", value: Math.round(rand(72, 84)),   unit: "mmHg", timestamp: iso(at) },
  ];
}

/** Watch: heart rate, SpO2, breathing rate and skin temperature. */
function watchReadings(at, heartRate = Math.round(rand(60, 78))) {
  return [
    { metric: "heart_rate",        value: heartRate,                  unit: "bpm",         timestamp: iso(at) },
    { metric: "oxygen_saturation", value: Math.round(rand(95, 99)),   unit: "%",           timestamp: iso(at) },
    { metric: "respiratory_rate",  value: Math.round(rand(13, 18)),   unit: "breaths/min", timestamp: iso(at) },
    { metric: "temperature",       value: round(rand(36.4, 37.1), 1), unit: "°C",          timestamp: iso(at) },
  ];
}

/** "Sync now": one fresh set of readings from all three devices (9 readings, different each time). */
export function latestReadings(now = new Date()) {
  const ago = m => new Date(now.getTime() - m * MIN);
  return [
    ...scaleReadings(rand(77.8, 78.8), ago(45)),   // stepped on the scale 45 min ago
    ...bpReadings(ago(30)),                        // BP cuff 30 min ago
    ...watchReadings(ago(5)),                      // watch 5 min ago
  ];
}

/**
 * Sample history for demoing Historical Trends (today is not included):
 *
 *  - Scale (weight, BMI, body fat): one weigh-in every morning for `scaleDays` days.
 *    Weight goes from ~84 kg down to ~78.3 kg, fast at first then levelling off,
 *    with day-to-day wobble and a small holiday bump. Body fat follows (~21.5% -> ~18.4%).
 *  - BP cuff + watch: every day for the last `vitalsDays` days (morning, plus afternoon
 *    and evening heart rate). Two evening heart rates are deliberately high and get flagged.
 *
 * Defaults (365 + 30 days) = 1,335 readings. The backend accepts 500 per request,
 * so send them with chunk() below.
 */
export function historyReadings({ scaleDays = 365, vitalsDays = 30 } = {}, now = new Date()) {
  const out = [];
  const spikes = new Set([Math.floor(vitalsDays * 0.3), Math.floor(vitalsDays * 0.7)]);

  for (let d = scaleDays; d >= 1; d--) {
    const day = new Date(now.getTime() - d * DAY);
    const at = (h, m) => { const t = new Date(day); t.setHours(h, m, 0, 0); return t; };

    // 0 at the start of the period -> 1 yesterday; ease-out = quick early loss, then a plateau.
    const progress = (scaleDays - d) / Math.max(scaleDays - 1, 1);
    const eased = 1 - (1 - progress) ** 2;
    const holiday = Math.exp(-(((progress - 0.55) / 0.04) ** 2)) * 1.2;   // ~1 kg bump mid-way
    const weight = 84 - 5.7 * eased + holiday + rand(-0.35, 0.35);
    const bodyFat = 21.5 - 3.1 * eased + holiday * 0.4 + rand(-0.3, 0.3);
    out.push(...scaleReadings(weight, at(7, 5), bodyFat));

    if (d <= vitalsDays) {
      out.push(...bpReadings(at(7, 15)));
      out.push(...watchReadings(at(7, 30), Math.round(rand(58, 66))));   // resting HR in the morning
      out.push({ metric: "heart_rate", value: Math.round(rand(70, 85)), unit: "bpm", timestamp: iso(at(14, 0)) });
      out.push({
        metric: "heart_rate",
        value: spikes.has(d) ? Math.round(rand(125, 135)) : Math.round(rand(65, 78)),   // spike = flagged
        unit: "bpm",
        timestamp: iso(at(20, 30)),
      });
    }
  }
  return out;
}

/** Split a list into batches (the backend accepts at most 500 readings per sync). */
export function chunk(list, size = 400) {
  const batches = [];
  for (let i = 0; i < list.length; i += size) batches.push(list.slice(i, i + size));
  return batches;
}
