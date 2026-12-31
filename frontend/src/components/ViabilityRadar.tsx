import { useState } from "react";

export interface PillarItem {
  dim: string;
  val: number;
}

interface ViabilityRadarProps {
  items: PillarItem[];
}

function shortAxisLabel(dim: string): string {
  const lower = dim.toLowerCase();
  if (lower.includes("market opportunity")) return "Market";
  if (lower.includes("competitive")) return "Moat";
  if (lower.includes("demand")) return "D/S fit";
  if (lower.includes("financial")) return "Financials";
  if (lower.includes("execution")) return "Execution";
  if (lower.includes("timing")) return "Timing";
  return dim.split(" ")[0] ?? dim;
}

function sentenceCase(s: string): string {
  const clean = s.trim();
  if (!clean) return clean;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function ViabilityRadar({ items }: ViabilityRadarProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (items.length === 0) {
    return (
      <p className="text-[13.5px] text-[var(--muted)]">
        Sub-dimension scores were not returned for this run.
      </p>
    );
  }

  const canPlotRadar = items.length >= 3;
  const cx = 148;
  const cy = 124;
  const maxR = 72;
  const levels = [2.5, 5, 7.5, 10];
  const n = items.length;

  const pointFor = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(10, val)) / 10) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = items
    .map((item, idx) => {
      const pt = pointFor(idx, item.val);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[240px_minmax(0,1fr)]">
      {canPlotRadar && (
        <div className="flex justify-center">
          <svg
            viewBox="0 0 296 248"
            className="h-auto w-full max-w-[236px] select-none"
            role="img"
            aria-label="Six-pillar viability radar chart"
          >
            {levels.map((lvl) => {
              const pts = items
                .map((_, idx) => {
                  const pt = pointFor(idx, lvl);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                })
                .join(" ");
              return (
                <polygon
                  key={lvl}
                  points={pts}
                  fill="none"
                  stroke={lvl === 10 ? "var(--border)" : "var(--rule)"}
                  strokeWidth={1}
                />
              );
            })}

            {items.map((item, idx) => {
              const edge = pointFor(idx, 10);
              const labelPos = pointFor(idx, 12.25);
              const anchor =
                Math.abs(labelPos.x - cx) < 10
                  ? "middle"
                  : labelPos.x > cx
                  ? "start"
                  : "end";
              const isActive = activeIdx === idx;
              return (
                <g key={item.dim}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={edge.x}
                    y2={edge.y}
                    stroke={isActive ? "var(--brand)" : "var(--rule)"}
                    strokeWidth={isActive ? 1.5 : 1}
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 4}
                    textAnchor={anchor}
                    fill={isActive ? "var(--text)" : "var(--muted)"}
                    fontSize="11.5"
                    fontWeight={isActive ? 600 : 500}
                  >
                    {shortAxisLabel(item.dim)}
                  </text>
                </g>
              );
            })}

            <polygon
              points={polygonPoints}
              fill="var(--brand)"
              fillOpacity={0.14}
              stroke="var(--brand)"
              strokeWidth={2}
              strokeLinejoin="round"
            />

            {items.map((item, idx) => {
              const pt = pointFor(idx, item.val);
              const isActive = activeIdx === idx;
              return (
                <circle
                  key={item.dim}
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 5.5 : 3.5}
                  fill={isActive ? "var(--primary)" : "var(--brand)"}
                  stroke="var(--surface)"
                  strokeWidth={1.8}
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                />
              );
            })}
          </svg>
        </div>
      )}

      <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
        {items.map((item, idx) => {
          const isActive = activeIdx === idx;
          const pct = Math.max(0.02, Math.min(1, item.val / 10));
          return (
            <button
              key={item.dim}
              type="button"
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx(null)}
              className={`block w-full cursor-pointer px-2.5 py-2.5 text-left transition-colors ${
                isActive ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--raised)]"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[13.5px]">
                <span className="font-medium text-[var(--text)]">{sentenceCase(item.dim)}</span>
                <span className="tabular text-[13px] font-semibold text-[var(--brand)]">
                  {item.val.toFixed(1)}
                  <span className="font-normal text-[var(--faint)]">/10</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--active)]">
                <div
                  className="h-full origin-left rounded-full bg-[var(--brand)] transition-transform duration-300 ease-out"
                  style={{ transform: `scaleX(${pct})` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
