import { DAY_MS, fmtDate } from "../lib/format.js";
import { niceTicks, SERIES_DASHES } from "../lib/chart.js";
import { locale, translateFlag, useI18n } from "../lib/i18n.js";

const W = 640, H = 300, L = 56, R = 28, T = 16, B = 44;   // size and margins (SVG units)

/**
 * Line chart of one or more metrics that share a unit, over a date range (CHART-1).
 * series: [{metric, name, color, points: [{id, t: Date, v: number, flag: string|null}]}]
 *         points sorted oldest -> newest
 * normal: [low, high] range to shade (only used when there is a single series), or undefined
 * label:  accessible description of the whole chart
 */
export default function LineChart({ series, start, end, unit, normal, label }) {
  const { t } = useI18n();
  const t0 = start.getTime(), t1 = end.getTime();
  const values = series.flatMap(s => s.points.map(p => p.v));
  const yTicks = niceTicks(Math.min(...values), Math.max(...values));
  const y0 = yTicks[0], y1 = yTicks.at(-1);

  const x = t => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const clampY = v => y(Math.min(Math.max(v, y0), y1));

  const longRange = (t1 - t0) / DAY_MS > 200;
  const fmtTick = d => d.toLocaleDateString(locale(), longRange ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" });
  const xTicks = Array.from({ length: 6 }, (_, i) => new Date(t0 + (i * (t1 - t0)) / 5));
  const midY = (H - B + T) / 2;

  const single = series.length === 1;
  // Two overlapping normal bands would be unreadable, so shade only a single metric's range.
  const showBand = single && normal && normal[1] >= y0 && normal[0] <= y1;
  const hasFlags = series.some(s => s.points.some(p => p.flag));
  const yLabel = `${single ? series[0].name : t("common.value")} (${unit})`;
  const dash = i => SERIES_DASHES[i % SERIES_DASHES.length] || undefined;

  return (
    <>
      {(!single || hasFlags || showBand) && (
        <div className="chart-legend">
          {series.map((s, i) => (
            <span key={s.metric}>
              <svg className="legend-swatch" viewBox="0 0 24 8" aria-hidden="true">
                <line x1="1" x2="23" y1="4" y2="4" style={{ stroke: s.color }} strokeDasharray={dash(i)} />
              </svg>
              {s.name}
            </span>
          ))}
          {hasFlags && <span><i className="legend-flag" aria-hidden="true" />{t("chart.legendFlagged")}</span>}
          {showBand && <span><i className="legend-band" aria-hidden="true" />{t("chart.legendNormal")}</span>}
        </div>
      )}
      <div className="chart" role="img" aria-label={label}>
        <svg viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg">
          {showBand && (
            <rect className="band" x={L} y={clampY(normal[1])} width={W - L - R} height={clampY(normal[0]) - clampY(normal[1])}>
              <title>{t("chart.normalRange", { lo: normal[0], hi: normal[1], unit })}</title>
            </rect>
          )}

          {yTicks.map(v => (
            <g key={v}>
              <line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
              <text className="tick" x={L - 6} y={y(v) + 4} textAnchor="end">{v}</text>
            </g>
          ))}
          {xTicks.map(d => (
            <text key={d.getTime()} className="tick" x={x(d.getTime())} y={H - B + 16} textAnchor="middle">{fmtTick(d)}</text>
          ))}

          <line className="axis" x1={L} x2={L} y1={T} y2={H - B} />
          <line className="axis" x1={L} x2={W - R} y1={H - B} y2={H - B} />
          <text className="axis-label" x={14} y={midY} textAnchor="middle" transform={`rotate(-90 14 ${midY})`}>{yLabel}</text>
          <text className="axis-label" x={(L + W - R) / 2} y={H - 6} textAnchor="middle">{t("chart.date")}</text>

          {series.map((s, i) => (
            <g key={s.metric} data-metric={s.metric}>
              {s.points.length > 1 && (
                <polyline
                  className="line"
                  style={{ stroke: s.color }}
                  strokeDasharray={dash(i)}
                  points={s.points.map(p => `${x(p.t.getTime())},${y(p.v)}`).join(" ")}
                />
              )}
              {s.points.map(p => (
                <circle
                  key={p.id}
                  className={"pt" + (p.flag ? " flagged" : "")}
                  style={p.flag ? undefined : { stroke: s.color }}
                  cx={x(p.t.getTime())}
                  cy={y(p.v)}
                  r={p.flag ? 5 : 4}
                >
                  <title>{`${s.name}: ${p.v} ${unit} — ${fmtDate(p.t)}${p.flag ? "\n⚠ " + translateFlag(p.flag) : ""}`}</title>
                </circle>
              ))}
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}
