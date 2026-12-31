import { motion } from "motion/react";
import CountUp from "@/components/reactbits/CountUp/CountUp";
import { scoreToneColor, statusPillClasses } from "@/lib/formatters";

interface ScoreGaugeProps {
  score: number | null;
  label: string | null;
  runKey: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function ScoreGauge({ score, label, runKey }: ScoreGaugeProps) {
  const cx = 92;
  const cy = 84;
  const radius = 62;
  const startAngle = -125;
  const totalSweep = 250;
  const pct = score !== null ? Math.max(0.02, Math.min(1, score / 10)) : 0;
  const valueAngle = startAngle + totalSweep * pct;
  const bgPath = describeArc(cx, cy, radius, startAngle, startAngle + totalSweep);
  const valuePath = pct > 0 ? describeArc(cx, cy, radius, startAngle, valueAngle) : "";
  const strokeColor = scoreToneColor(score);
  const ticks = Array.from({ length: 11 }, (_, i) => startAngle + (totalSweep * i) / 10);

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative h-[156px] w-[184px]">
        <svg
          viewBox="0 0 184 156"
          className="h-full w-full"
          role="img"
          aria-label={`Viability score ${score ?? "unavailable"} out of 10${label ? `, ${label} conviction` : ""}`}
        >
          {ticks.map((angle, i) => {
            const outer = polarToCartesian(cx, cy, radius + 10, angle);
            const inner = polarToCartesian(cx, cy, radius + (i % 5 === 0 ? 5 : 7), angle);
            return (
              <line
                key={i}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={i / 10 <= pct ? strokeColor : "var(--border)"}
                strokeWidth={i % 5 === 0 ? 1.6 : 1}
                strokeLinecap="round"
              />
            );
          })}

          <path
            d={bgPath}
            fill="none"
            stroke="var(--active)"
            strokeWidth={9}
            strokeLinecap="round"
          />

          {valuePath && (
            <motion.path
              key={`${runKey}-${score}`}
              d={valuePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={9}
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0.45 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.2, 0, 0, 1] }}
            />
          )}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-5">
          <span className="text-[12px] font-medium text-[var(--muted)]">Viability</span>
          <div className="tabular mt-0.5 flex items-baseline gap-0.5 text-[34px] leading-none font-semibold tracking-[-0.03em] text-[var(--text)]">
            {score !== null ? (
              <CountUp key={runKey} to={score} decimals={1} duration={0.5} trigger="load" />
            ) : (
              <span>—</span>
            )}
            <span className="text-[13px] font-medium text-[var(--faint)]">/10</span>
          </div>
          {label && (
            <span
              className={`mt-2.5 inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${statusPillClasses(
                score
              )}`}
            >
              {label} conviction
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
