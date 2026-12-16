import { useMemo, useState } from "react";
import { RunwayChart } from "@/components/RunwayChart";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  type EvaluationReport,
  type UnitEconSeed,
} from "@/types";

interface SimulatorPanelProps {
  report: EvaluationReport;
}

export function SimulatorPanel({ report }: SimulatorPanelProps) {
  const initialSeed = useMemo(() => extractUnitEconomicsSeed(report), [report]);
  const [seed, setSeed] = useState<UnitEconSeed>(initialSeed);
  const [seriesKey, setSeriesKey] = useState<"cash_balance" | "mrr">("cash_balance");
  const sim = useMemo(() => computeUnitEconomics(seed, 24), [seed]);

  const update = <K extends keyof UnitEconSeed>(key: K, val: number) => {
    setSeed((prev) => ({ ...prev, [key]: Number.isFinite(val) ? val : 0 }));
  };

  const endPoint = sim.series[sim.series.length - 1];
  const headlineValue = seriesKey === "cash_balance" ? endPoint?.cash_balance ?? 0 : endPoint?.mrr ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] lg:grid-cols-4">
        <div className="p-4 lg:border-r lg:border-[var(--border)]">
          <div className="text-[13px] text-[var(--muted)]">
            Lifetime value{sim.ltv_capped_36m ? " (36m cap)" : ""}
          </div>
          <div className="tabular mt-1.5 text-[24px] leading-tight font-medium">
            ${sim.ltv.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            At {seed.monthly_churn_pct}% monthly churn
          </div>
        </div>
        <div className="border-l border-[var(--border)] p-4 lg:border-l-0 lg:border-r">
          <div className="text-[13px] text-[var(--muted)]">LTV to CAC ratio</div>
          <div className="tabular mt-1.5 text-[24px] leading-tight font-medium">
            {sim.ltv_cac_ratio !== null ? `${sim.ltv_cac_ratio}x` : "—"}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            {sim.ltv_cac_ratio !== null && sim.ltv_cac_ratio >= 3
              ? "Above 3.0x target"
              : "Below 3.0x target"}
          </div>
        </div>
        <div className="border-t border-[var(--border)] p-4 lg:border-t-0 lg:border-r">
          <div className="text-[13px] text-[var(--muted)]">CAC payback</div>
          <div className="tabular mt-1.5 text-[24px] leading-tight font-medium">
            {sim.payback_months !== null ? `${sim.payback_months} mo` : "—"}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            Gross margin {seed.gross_margin_pct}%
          </div>
        </div>
        <div className="border-t border-l border-[var(--border)] p-4 lg:border-t-0 lg:border-l-0">
          <div className="text-[13px] text-[var(--muted)]">Break-even users</div>
          <div className="tabular mt-1.5 text-[24px] leading-tight font-medium">
            {sim.breakeven_customers !== null ? sim.breakeven_customers.toLocaleString() : "—"}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            Covers ${seed.monthly_burn.toLocaleString()}/mo burn
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-[16px] font-semibold">Assumptions</h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Adjust pricing, churn, acquisition cost, and fixed burn.
            </p>
          </div>
          <div className="space-y-4">
            <SliderControl
              label="Monthly price ($)"
              value={seed.monthly_price}
              min={1}
              max={500}
              step={1}
              onChange={(v) => update("monthly_price", v)}
            />
            <SliderControl
              label="Monthly churn (%)"
              value={seed.monthly_churn_pct}
              min={0}
              max={25}
              step={0.5}
              onChange={(v) => update("monthly_churn_pct", v)}
            />
            <SliderControl
              label="Customer acquisition cost ($)"
              value={seed.cac}
              min={0}
              max={1000}
              step={5}
              onChange={(v) => update("cac", v)}
            />
            <SliderControl
              label="Gross margin (%)"
              value={seed.gross_margin_pct}
              min={10}
              max={100}
              step={1}
              onChange={(v) => update("gross_margin_pct", v)}
            />
            <SliderControl
              label="New customers per month"
              value={seed.new_customers_per_month}
              min={1}
              max={300}
              step={1}
              onChange={(v) => update("new_customers_per_month", v)}
            />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="sim-burn" className="text-[13px] font-medium text-[var(--text)]">Monthly burn ($)</label>
                <Input
                  id="sim-burn"
                  type="number"
                  min={0}
                  step={500}
                  className="h-9 border-[var(--control)] bg-[var(--surface)]"
                  value={seed.monthly_burn}
                  onChange={(e) => update("monthly_burn", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sim-cash" className="text-[13px] font-medium text-[var(--text)]">Starting cash ($)</label>
                <Input
                  id="sim-cash"
                  type="number"
                  min={0}
                  step={5000}
                  className="h-9 border-[var(--control)] bg-[var(--surface)]"
                  value={seed.starting_cash}
                  onChange={(e) => update("starting_cash", Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold">
                24-month {seriesKey === "cash_balance" ? "cash balance" : "recurring revenue"}
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                {sim.cashflow_positive_month
                  ? `Cashflow positive in month ${sim.cashflow_positive_month}`
                  : "Cashflow remains negative across 24 months"}
                {sim.runway_months
                  ? ` · Cash depletes in month ${sim.runway_months}`
                  : " · Solvent over 24m horizon"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-lg bg-[var(--raised)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSeriesKey("cash_balance")}
                  className={`h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors ${
                    seriesKey === "cash_balance"
                      ? "bg-[var(--surface)] text-[var(--text)]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Cash balance
                </button>
                <button
                  type="button"
                  onClick={() => setSeriesKey("mrr")}
                  className={`h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors ${
                    seriesKey === "mrr"
                      ? "bg-[var(--surface)] text-[var(--text)]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Monthly MRR
                </button>
              </div>
              <span className="tabular text-base font-semibold">
                ${headlineValue.toLocaleString()}
              </span>
            </div>
          </div>

          <RunwayChart data={sim.series} dataKey={seriesKey} height={260} />
        </div>
      </div>
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-[var(--muted)]">{label}</span>
        <span className="tabular font-medium text-[var(--text)]">{value}</span>
      </div>
      <Slider
        label={label}
        value={[Math.min(max, Math.max(min, value))]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      />
    </div>
  );
}
