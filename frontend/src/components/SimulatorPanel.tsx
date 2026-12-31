import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw, Sparkles } from "lucide-react";
import { RunwayChart } from "@/components/RunwayChart";
import { StructuredDetails } from "@/components/StructuredDetails";
import { Slider } from "@/components/ui/slider";
import {
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  solveTargetBreakEvenPrice,
  type EvaluationReport,
  type UnitEconSeed,
} from "@/types";

interface SimulatorPanelProps {
  report: EvaluationReport;
}

interface ScenarioItem {
  year_1_revenue?: number | string;
  key_driver?: string;
}

function parseNumeric(raw: number | string | undefined): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/,/g, "");
    const m = cleaned.match(/(\d+(?:\.\d+)?)\s*([kKmMbB])?/);
    if (!m) return 0;
    const base = Number(m[1]);
    const suffix = (m[2] ?? "").toLowerCase();
    if (suffix === "b") return base * 1_000_000_000;
    if (suffix === "m") return base * 1_000_000;
    if (suffix === "k") return base * 1_000;
    return base;
  }
  return 0;
}

export function SimulatorPanel({ report }: SimulatorPanelProps) {
  const initialSeed = useMemo(() => extractUnitEconomicsSeed(report), [report]);
  const [seed, setSeed] = useState<UnitEconSeed>(initialSeed);
  const [seriesKey, setSeriesKey] = useState<"cash_balance" | "mrr">("cash_balance");
  const [solvedNote, setSolvedNote] = useState<string | null>(null);
  const [showRawModel, setShowRawModel] = useState(false);

  const sim = useMemo(() => computeUnitEconomics(seed, 24), [seed]);

  const update = <K extends keyof UnitEconSeed>(key: K, val: number) => {
    setSolvedNote(null);
    setSeed((prev) => ({ ...prev, [key]: Number.isFinite(val) ? val : 0 }));
  };

  const applyBreakEvenTarget = () => {
    const targetPrice = solveTargetBreakEvenPrice(seed);
    setSeed((prev) => ({ ...prev, monthly_price: targetPrice }));
    setSolvedNote(
      `Set monthly price to $${targetPrice}/mo for month-12 cashflow break-even and at least 3.0× LTV:CAC.`
    );
  };

  const contribPerUser = Math.round(seed.monthly_price * (seed.gross_margin_pct / 100) * 100) / 100;
  const milestones = [0, 5, 11, 17, sim.series.length - 1]
    .filter((idx, pos, arr) => idx >= 0 && idx < sim.series.length && arr.indexOf(idx) === pos)
    .map((idx) => sim.series[idx]);

  const scenarios = (report.financial_analysis?.scenarios ?? null) as
    | Record<string, ScenarioItem>
    | null;
  const supplyEcon = report.financial_analysis?.supply_side_economics as
    | Record<string, unknown>
    | undefined;

  const maxScenarioRev = scenarios
    ? Math.max(
        1,
        ...(["bear", "base", "bull"] as const).map((t) => parseNumeric(scenarios[t]?.year_1_revenue))
      )
    : 1;

  const remainingFinancials = useMemo(() => {
    const fin = { ...(report.financial_analysis ?? {}) };
    delete fin.unit_economics_seed;
    delete fin.scenarios;
    delete fin.supply_side_economics;
    return fin;
  }, [report.financial_analysis]);

  const healthyRatio = sim.ltv_cac_ratio !== null && sim.ltv_cac_ratio >= 3;

  return (
    <div className="space-y-6">
      {/* KPI Ledger Strip */}
      <section className="vl-sheet grid grid-cols-2 divide-y divide-[var(--rule)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:p-5">
          <div className="text-[12px] font-medium text-[var(--muted)]">
            Lifetime value{sim.ltv_capped_36m ? " (36m cap)" : ""}
          </div>
          <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
            ${Math.round(sim.ltv).toLocaleString()}
          </div>
          <div className="mt-1 text-[12px] text-[var(--faint)]">
            ${contribPerUser.toFixed(0)}/mo contrib at {seed.monthly_churn_pct}% churn
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[12px] font-medium text-[var(--muted)]">LTV : CAC ratio</div>
          <div
            className={`tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] ${
              sim.ltv_cac_ratio === null
                ? "text-[var(--text)]"
                : healthyRatio
                ? "text-[var(--positive)]"
                : "text-[var(--negative)]"
            }`}
          >
            {sim.ltv_cac_ratio !== null ? `${sim.ltv_cac_ratio}x` : "—"}
          </div>
          <div className="mt-1 text-[12px] text-[var(--faint)]">
            {sim.ltv_cac_ratio === null
              ? "Set CAC above $0"
              : healthyRatio
              ? "Above 3.0× benchmark"
              : "Below 3.0× benchmark"}
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[12px] font-medium text-[var(--muted)]">CAC payback</div>
          <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
            {sim.payback_months !== null ? `${sim.payback_months} mo` : "—"}
          </div>
          <div className="mt-1 text-[12px] text-[var(--faint)]">
            {seed.gross_margin_pct}% margin on ${seed.cac} CAC
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[12px] font-medium text-[var(--muted)]">Break-even scale</div>
          <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
            {sim.breakeven_customers !== null ? sim.breakeven_customers.toLocaleString() : "—"}
          </div>
          <div className="mt-1 text-[12px] text-[var(--faint)]">
            Users to cover ${seed.monthly_burn.toLocaleString()}/mo burn
          </div>
        </div>
      </section>

      {/* Equal-Height Paired Row: Aligned Assumptions ↔ Runway Chart + Milestones */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <section className="vl-sheet flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-5">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">Model assumptions</h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
                Drag sliders or edit exact values.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={applyBreakEvenTarget}
                className="vl-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] bg-[var(--brand-soft)] px-2.5 text-[12px] font-semibold text-[var(--brand-ink)] hover:opacity-90"
              >
                <Sparkles className="size-3" />
                Solve M12 price
              </button>
              <button
                type="button"
                onClick={() => {
                  setSolvedNote(null);
                  setSeed(initialSeed);
                }}
                aria-label="Reset assumptions"
                className="vl-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--muted)] hover:border-[var(--control)] hover:text-[var(--text)]"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            </div>
          </div>

          {solvedNote && (
            <div
              role="status"
              className="mb-4 rounded-[8px] bg-[var(--brand-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--brand-ink)]"
            >
              {solvedNote}
            </div>
          )}

          <div className="flex-1 space-y-4">
            <SliderControl
              id="sim-price"
              label="Monthly price"
              prefix="$"
              value={seed.monthly_price}
              min={1}
              max={500}
              step={1}
              onChange={(v) => update("monthly_price", v)}
            />
            <SliderControl
              id="sim-churn"
              label="Monthly churn"
              suffix="%"
              value={seed.monthly_churn_pct}
              min={0}
              max={25}
              step={0.5}
              onChange={(v) => update("monthly_churn_pct", v)}
            />
            <SliderControl
              id="sim-cac"
              label="Customer acquisition cost"
              prefix="$"
              value={seed.cac}
              min={0}
              max={1000}
              step={5}
              onChange={(v) => update("cac", v)}
            />
            <SliderControl
              id="sim-margin"
              label="Gross margin"
              suffix="%"
              value={seed.gross_margin_pct}
              min={10}
              max={100}
              step={1}
              onChange={(v) => update("gross_margin_pct", v)}
            />
            <SliderControl
              id="sim-acq"
              label="New customers"
              suffix="/mo"
              value={seed.new_customers_per_month}
              min={1}
              max={300}
              step={1}
              onChange={(v) => update("new_customers_per_month", v)}
            />
          </div>

          <div className="vl-hairline-t mt-5 grid grid-cols-2 gap-3 pt-4">
            <div className="space-y-1.5">
              <label htmlFor="sim-burn" className="text-[12.5px] font-medium text-[var(--text)]">
                Monthly burn
              </label>
              <div className="vl-input-group w-full">
                <span className="pl-2.5 text-[12.5px] text-[var(--muted)]">$</span>
                <input
                  id="sim-burn"
                  type="number"
                  min={0}
                  step={500}
                  className="text-base sm:text-[13px]"
                  value={seed.monthly_burn}
                  onChange={(e) => update("monthly_burn", Number(e.target.value))}
                />
                <span className="pr-2.5 text-[12px] text-[var(--faint)]">/mo</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sim-cash" className="text-[12.5px] font-medium text-[var(--text)]">
                Starting cash
              </label>
              <div className="vl-input-group w-full">
                <span className="pl-2.5 text-[12.5px] text-[var(--muted)]">$</span>
                <input
                  id="sim-cash"
                  type="number"
                  min={0}
                  step={5000}
                  className="text-base sm:text-[13px]"
                  value={seed.starting_cash}
                  onChange={(e) => update("starting_cash", Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="vl-sheet flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                24-month {seriesKey === "cash_balance" ? "cash runway" : "monthly revenue"}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold ${
                    sim.cashflow_positive_month
                      ? "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]"
                      : "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]"
                  }`}
                >
                  {sim.cashflow_positive_month
                    ? `Cashflow positive M${sim.cashflow_positive_month}`
                    : "Negative through M24"}
                </span>
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold ${
                    sim.runway_months
                      ? "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]"
                      : "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]"
                  }`}
                >
                  {sim.runway_months ? `Cash exhausted M${sim.runway_months}` : "Solvent at M24"}
                </span>
              </div>
            </div>

            <div
              role="group"
              aria-label="Chart metric"
              className="inline-flex rounded-[8px] bg-[var(--raised)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={seriesKey === "cash_balance"}
                onClick={() => setSeriesKey("cash_balance")}
                className={`h-8 cursor-pointer rounded-[6px] px-3 text-[12.5px] font-medium transition-colors ${
                  seriesKey === "cash_balance"
                    ? "bg-[var(--surface)] text-[var(--text)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                Cash balance
              </button>
              <button
                type="button"
                aria-pressed={seriesKey === "mrr"}
                onClick={() => setSeriesKey("mrr")}
                className={`h-8 cursor-pointer rounded-[6px] px-3 text-[12.5px] font-medium transition-colors ${
                  seriesKey === "mrr"
                    ? "bg-[var(--surface)] text-[var(--text)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                Monthly MRR
              </button>
            </div>
          </div>

          <RunwayChart
            data={sim.series}
            dataKey={seriesKey}
            height={252}
            cashflowPositiveMonth={sim.cashflow_positive_month}
            runwayMonths={sim.runway_months}
          />

          {/* Compact 5-milestone ledger balances card heights and surfaces exact figures */}
          <div className="vl-hairline-t mt-auto pt-4">
            <div className="vl-scroll overflow-x-auto">
              <table className="w-full min-w-[400px] border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--rule)] text-[11.5px] font-medium text-[var(--muted)]">
                    <th className="py-1.5 pr-3 text-start">Month</th>
                    <th className="py-1.5 px-3 text-end">Users</th>
                    <th className="py-1.5 px-3 text-end">MRR</th>
                    <th className="py-1.5 px-3 text-end">Net / mo</th>
                    <th className="py-1.5 pl-3 text-end">Cash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)] tabular">
                  {milestones.map((pt) => (
                    <tr key={pt.month}>
                      <td className="mono py-1.5 pr-3 font-medium text-[var(--brand)]">
                        M{pt.month}
                      </td>
                      <td className="py-1.5 px-3 text-end text-[var(--muted)]">
                        {Math.round(pt.active_customers).toLocaleString()}
                      </td>
                      <td className="py-1.5 px-3 text-end text-[var(--text)]">
                        ${pt.mrr.toLocaleString()}
                      </td>
                      <td
                        className={`py-1.5 px-3 text-end font-medium ${
                          pt.net_cashflow >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                        }`}
                      >
                        {pt.net_cashflow >= 0
                          ? `+$${pt.net_cashflow.toLocaleString()}`
                          : `-$${Math.abs(pt.net_cashflow).toLocaleString()}`}
                      </td>
                      <td className="py-1.5 pl-3 text-end font-semibold text-[var(--text)]">
                        ${pt.cash_balance.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* Bear / Base / Bull Comparative Bars */}
      {scenarios && (
        <section className="vl-sheet p-5 sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text)]">
              Year-1 revenue scenarios
            </h2>
            <span className="text-[12.5px] text-[var(--muted)]">
              Bear, base, and bull projections
            </span>
          </div>
          <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
            {(["bear", "base", "bull"] as const).map((tier) => {
              const sc = scenarios[tier];
              if (!sc) return null;
              const revNum = parseNumeric(sc.year_1_revenue);
              const revText =
                typeof sc.year_1_revenue === "number"
                  ? `$${sc.year_1_revenue.toLocaleString()}`
                  : sc.year_1_revenue || "—";
              const barColor =
                tier === "bull"
                  ? "var(--positive)"
                  : tier === "bear"
                  ? "var(--negative)"
                  : "var(--brand)";
              const ratio = revNum > 0 ? Math.max(0.04, Math.min(1, revNum / maxScenarioRev)) : 0;
              return (
                <div
                  key={tier}
                  className="grid gap-3 py-3.5 sm:grid-cols-[88px_minmax(0,1fr)_140px] sm:items-center"
                >
                  <span className="text-[13px] font-semibold capitalize text-[var(--text)]">
                    {tier} case
                  </span>
                  <div className="space-y-1.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--active)]">
                      <div
                        className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
                        style={{ backgroundColor: barColor, transform: `scaleX(${ratio})` }}
                      />
                    </div>
                    {sc.key_driver && (
                      <p className="text-[12.5px] text-[var(--muted)]">{sc.key_driver}</p>
                    )}
                  </div>
                  <div className="tabular text-[18px] font-semibold text-[var(--text)] sm:text-end">
                    {revText}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Supply-Side Economics & Collapsible Full Model */}
      {(supplyEcon || Object.keys(remainingFinancials).length > 0) && (
        <section className="vl-sheet p-5 sm:p-6">
          <button
            type="button"
            aria-expanded={showRawModel}
            onClick={() => setShowRawModel((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 text-start"
          >
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Detailed financial model and COGS notes
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
                Underlying analyst tables, supply-side economics, and cost assumptions.
              </p>
            </div>
            {showRawModel ? (
              <ChevronUp className="size-4 shrink-0 text-[var(--muted)]" />
            ) : (
              <ChevronDown className="size-4 shrink-0 text-[var(--muted)]" />
            )}
          </button>

          {showRawModel && (
            <div className="vl-hairline-t mt-5 grid gap-8 pt-5 lg:grid-cols-12">
              {supplyEcon && (
                <div className="lg:col-span-5">
                  <h3 className="mb-3 text-[13.5px] font-semibold text-[var(--text)]">
                    Supply-side and COGS economics
                  </h3>
                  <StructuredDetails data={supplyEcon} />
                </div>
              )}
              <div className={supplyEcon ? "lg:col-span-7" : "lg:col-span-12"}>
                <h3 className="mb-3 text-[13.5px] font-semibold text-[var(--text)]">
                  Financial projections
                </h3>
                <StructuredDetails data={remainingFinancials} />
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step,
  prefix = "",
  suffix = "",
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-[var(--text)]">
          {label}
        </label>
        <div className="vl-input-group w-[104px] shrink-0">
          {prefix && (
            <span className="pl-2 text-[12px] text-[var(--muted)] select-none">{prefix}</span>
          )}
          <input
            id={id}
            type="number"
            min={min}
            step={step}
            className="text-end text-base sm:text-[13px]"
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          {suffix && (
            <span className="pr-2 text-[12px] text-[var(--faint)] select-none">{suffix}</span>
          )}
        </div>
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
