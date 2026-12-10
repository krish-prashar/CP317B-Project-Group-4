// Blood pressure is stored as two readings (systolic + diastolic, same timestamp) so each
// number can be validated and flagged on its own. In the app it is shown as one item,
// "123/78 mmHg", under the combined key "blood_pressure".

export const BP = "blood_pressure";
export const BP_SYS = "blood_pressure_systolic";
export const BP_DIA = "blood_pressure_diastolic";
export const BP_UNIT = "mmHg";

export const isBpPart = metric => metric === BP_SYS || metric === BP_DIA;

/** Metric keys with systolic/diastolic replaced by one "blood_pressure" (where the first one was). */
export function mergeBpKeys(keys) {
  const out = [];
  for (const k of keys) {
    const key = isBpPart(k) ? BP : k;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

/** "123/78" (a missing half shows as "–"). */
export const formatBp = (sys, dia) => `${sys ?? "–"}/${dia ?? "–"}`;

/**
 * Merge systolic/diastolic readings taken at the same moment into one row:
 *   { id, metric: "blood_pressure", timestamp, sys, dia, value: "123/78", unit: "mmHg",
 *     flag_reason, flags: [{part: "sys"|"dia", reason}] }
 * Other readings are passed through unchanged. Order follows the input (newest first).
 */
export function combineBp(rows) {
  const out = [];
  const pairs = new Map();   // timestamp (ms) -> combined row
  for (const r of rows) {
    if (!isBpPart(r.metric)) { out.push(r); continue; }
    const key = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(r.timestamp) ? r.timestamp : r.timestamp + "Z").getTime();
    let row = pairs.get(key);
    if (!row) {
      row = { id: `bp-${r.id}`, metric: BP, timestamp: r.timestamp, sys: null, dia: null, unit: r.unit, source: r.source, flags: [] };
      pairs.set(key, row);
      out.push(row);
    }
    const part = r.metric === BP_SYS ? "sys" : "dia";
    row[part] = r.value;
    if (r.flag_reason) row.flags.push({ part, reason: r.flag_reason });
  }
  for (const row of pairs.values()) {
    row.value = formatBp(row.sys, row.dia);
    row.flag_reason = row.flags.length ? row.flags.map(f => f.reason).join("; ") : null;
  }
  return out;
}

/** Flag text for a combined row, e.g. "Systolic: Above normal range (90–140 mmHg)", translated. */
export function bpFlagText(row, t, translateFlag) {
  return row.flags
    .map(f => t("bp.flagPart", { part: t(f.part === "sys" ? "bp.systolic" : "bp.diastolic"), reason: translateFlag(f.reason) }))
    .join("; ");
}
