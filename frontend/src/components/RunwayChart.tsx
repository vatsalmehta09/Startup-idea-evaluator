import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { UnitEconPoint } from "@/types";

interface RunwayChartProps {
  data: UnitEconPoint[];
  dataKey: "cash_balance" | "mrr";
  height?: number;
  cashflowPositiveMonth?: number | null;
  runwayMonths?: number | null;
}

export function RunwayChart({
  data,
  dataKey,
  height = 248,
  cashflowPositiveMonth,
  runwayMonths,
}: RunwayChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();
  if (!data.length) return null;

  const W = 680;
  const H = height;
  const pad = { top: 20, right: 16, bottom: 26, left: 60 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const vals = data.map((d) => d[dataKey]);
  const rawMin = Math.min(0, ...vals);
  const rawMax = Math.max(1000, ...vals);
  const span = rawMax - rawMin || 1;
  const step = Math.pow(10, Math.floor(Math.log10(span / 4))) * 2;
  const minVal = Math.floor(rawMin / step) * step;
  const maxVal = Math.ceil(rawMax / step) * step;
  const ySpan = maxVal - minVal || 1;

  const xFor = (i: number) =>
    pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const yFor = (v: number) => pad.top + ((maxVal - v) / ySpan) * plotH;

  const linePts = data.map((d, i) => `${xFor(i).toFixed(1)},${yFor(d[dataKey]).toFixed(1)}`).join(" ");
  const baselineY = yFor(Math.max(minVal, Math.min(maxVal, 0)));
  const areaPath = `M ${xFor(0).toFixed(1)},${baselineY.toFixed(1)} L ${data
    .map((d, i) => `${xFor(i).toFixed(1)},${yFor(d[dataKey]).toFixed(1)}`)
    .join(" L ")} L ${xFor(data.length - 1).toFixed(1)},${baselineY.toFixed(1)} Z`;

  const yTicks = Array.from({ length: 5 }, (_, idx) => minVal + (ySpan * idx) / 4);
  const xTickIndices = [0, 5, 11, 17, data.length - 1].filter(
    (idx, pos, arr) => idx >= 0 && idx < data.length && arr.indexOf(idx) === pos
  );

  const fmtTick = (v: number) => {
    const abs = Math.abs(v);
    const sign = v < 0 ? "-" : "";
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}$${Math.round(abs / 1000)}k`;
    return `${sign}$${Math.round(abs)}`;
  };

  const last = data.length - 1;
  const displayIdx = hoverIdx ?? last;
  const active = data[displayIdx];
  const activeX = hoverIdx !== null ? xFor(hoverIdx) : null;
  const activeY = hoverIdx !== null ? yFor(data[hoverIdx][dataKey]) : null;
  const seriesName = dataKey === "cash_balance" ? "cash balance" : "monthly recurring revenue";

  const breakevenIdx =
    cashflowPositiveMonth && cashflowPositiveMonth >= 1 && cashflowPositiveMonth <= data.length
      ? cashflowPositiveMonth - 1
      : null;
  const depletionIdx =
    runwayMonths && runwayMonths >= 1 && runwayMonths <= data.length ? runwayMonths - 1 : null;

  const pickFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((x - pad.left) / plotW) * last);
    setHoverIdx(Math.max(0, Math.min(last, idx)));
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -Infinity,
      End: Infinity,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    setHoverIdx((prev) => Math.max(0, Math.min(last, (prev ?? last) + moves[e.key])));
  };

  return (
    <div className="space-y-3">
      {/* HTML readout strip stays crisp >= 12px at every viewport including 360px mobile */}
      <div className="vl-plane flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[12.5px]">
        <div className="flex items-center gap-2">
          <span className="mono font-medium text-[var(--brand)]">M{active.month}</span>
          <span className="tabular font-semibold text-[var(--text)]">
            ${active[dataKey].toLocaleString()}
          </span>
          <span className="text-[var(--muted)]">{seriesName}</span>
        </div>
        <div className="tabular flex items-center gap-3 text-[12px] text-[var(--muted)]">
          <span>{Math.round(active.active_customers)} active users</span>
          <span className={active.net_cashflow >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}>
            Net{" "}
            {active.net_cashflow >= 0
              ? `+$${active.net_cashflow.toLocaleString()}`
              : `-$${Math.abs(active.net_cashflow).toLocaleString()}`}
            /mo
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          style={{ touchAction: "pan-y" }}
          role="img"
          tabIndex={0}
          aria-label={`24-month ${seriesName} chart, ending at $${data[last][dataKey].toLocaleString()}. Scrub or use left and right arrow keys to inspect any month.`}
          onPointerMove={pickFromPointer}
          onPointerDown={pickFromPointer}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHoverIdx(null)}
          onFocus={() => setHoverIdx((prev) => prev ?? last)}
          onBlur={() => setHoverIdx(null)}
          onKeyDown={onKeyDown}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tv, i) => {
            const y = yFor(tv);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  x2={W - pad.right}
                  y1={y}
                  y2={y}
                  stroke={tv === 0 ? "var(--control)" : "var(--rule)"}
                  strokeWidth={tv === 0 ? 1.25 : 1}
                  strokeOpacity={tv === 0 ? 0.55 : 1}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--muted)"
                  fontSize="12"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {fmtTick(tv)}
                </text>
              </g>
            );
          })}

          {xTickIndices.map((idx) => (
            <text
              key={idx}
              x={xFor(idx)}
              y={H - 6}
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="12"
            >
              M{data[idx].month}
            </text>
          ))}

          {breakevenIdx !== null && (
            <g>
              <line
                x1={xFor(breakevenIdx)}
                x2={xFor(breakevenIdx)}
                y1={pad.top}
                y2={H - pad.bottom}
                stroke="var(--positive)"
                strokeDasharray="3 3"
                strokeOpacity="0.7"
              />
              <text
                x={Math.min(W - 88, xFor(breakevenIdx) + 6)}
                y={pad.top + 11}
                fill="var(--positive)"
                fontSize="11.5"
                fontWeight="600"
              >
                Net + M{cashflowPositiveMonth}
              </text>
            </g>
          )}

          {depletionIdx !== null && dataKey === "cash_balance" && (
            <g>
              <line
                x1={xFor(depletionIdx)}
                x2={xFor(depletionIdx)}
                y1={pad.top}
                y2={H - pad.bottom}
                stroke="var(--negative)"
                strokeDasharray="3 3"
                strokeOpacity="0.7"
              />
              <text
                x={Math.min(W - 92, xFor(depletionIdx) + 6)}
                y={pad.top + 26}
                fill="var(--negative)"
                fontSize="11.5"
                fontWeight="600"
              >
                Cash 0 M{runwayMonths}
              </text>
            </g>
          )}

          <path d={areaPath} fill={`url(#${gradId})`} />
          <polyline
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePts}
          />

          {activeX !== null && activeY !== null && (
            <g>
              <line
                x1={activeX}
                x2={activeX}
                y1={pad.top}
                y2={H - pad.bottom}
                stroke="var(--control)"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeX}
                cy={activeY}
                r="4.5"
                fill="var(--brand)"
                stroke="var(--surface)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
        <p className="sr-only" aria-live="polite">
          {`Month ${active.month}: $${active[dataKey].toLocaleString()} ${seriesName}, ${Math.round(active.active_customers)} active users`}
        </p>
      </div>
    </div>
  );
}
