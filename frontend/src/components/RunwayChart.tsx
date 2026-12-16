import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { UnitEconPoint } from "@/types";

interface RunwayChartProps {
  data: UnitEconPoint[];
  dataKey: "cash_balance" | "mrr";
  height?: number;
}

export function RunwayChart({ data, dataKey, height = 220 }: RunwayChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) return null;

  const W = 680;
  const H = height;
  const pad = { top: 14, right: 16, bottom: 26, left: 54 };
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
    if (abs >= 1000) return `${sign}$${Math.round(abs / 1000)}k`;
    return `${sign}$${Math.round(abs)}`;
  };

  const active = hoverIdx !== null ? data[hoverIdx] : null;
  const activeX = hoverIdx !== null ? xFor(hoverIdx) : 0;
  const activeY = active ? yFor(active[dataKey]) : 0;
  const seriesName = dataKey === "cash_balance" ? "cash balance" : "monthly revenue";
  const last = data.length - 1;

  // Pointer events cover mouse, pen and touch; map the pointer x back into viewBox space.
  const pickFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((x - pad.left) / plotW) * last);
    setHoverIdx(Math.max(0, Math.min(last, idx)));
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };
    if (!(e.key in moves)) return;
    e.preventDefault();
    setHoverIdx((prev) => Math.max(0, Math.min(last, (prev ?? last) + moves[e.key])));
  };

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full select-none"
        style={{ touchAction: "pan-y" }}
        role="img"
        tabIndex={0}
        aria-label={`24-month ${seriesName} trajectory, ending at $${data[last][dataKey].toLocaleString()}. Use left and right arrow keys to read each month.`}
        onPointerMove={pickFromPointer}
        onPointerDown={pickFromPointer}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHoverIdx(null)}
        onFocus={() => setHoverIdx((prev) => prev ?? last)}
        onBlur={() => setHoverIdx(null)}
        onKeyDown={onKeyDown}
      >
        {yTicks.map((tv, i) => {
          const y = yFor(tv);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                stroke={tv === 0 ? "var(--border)" : "var(--rule)"}
                strokeWidth={tv === 0 ? 1.5 : 1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--muted)"
                fontSize="11.5"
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
            fontSize="11.5"
          >
            M{data[idx].month}
          </text>
        ))}

        <path d={areaPath} fill="var(--brand)" fillOpacity="0.12" />
        <polyline
          fill="none"
          stroke="var(--brand)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePts}
        />

        {active && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={pad.top}
              y2={H - pad.bottom}
              stroke="var(--control)"
              strokeDasharray="3 3"
            />
            <circle cx={activeX} cy={activeY} r="4" fill="var(--brand)" stroke="var(--surface)" strokeWidth="1.5" />
            <g
              transform={`translate(${Math.min(W - 134, Math.max(pad.left + 4, activeX - 60))}, ${Math.max(
                4,
                activeY - 34
              )})`}
            >
              <rect width="124" height="24" rx="5" fill="var(--primary)" />
              <text
                x="62"
                y="16"
                textAnchor="middle"
                fill="var(--primary-ink)"
                fontSize="11.5"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                M{active.month}: ${active[dataKey].toLocaleString()}
              </text>
            </g>
          </g>
        )}
      </svg>
      <p className="sr-only" aria-live="polite">
        {active ? `Month ${active.month}: $${active[dataKey].toLocaleString()} ${seriesName}` : ""}
      </p>
    </div>
  );
}
