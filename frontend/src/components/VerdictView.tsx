import { AlertTriangle, ArrowRight, CheckCircle2, Circle, XCircle } from "lucide-react";
import { ScoreGauge } from "@/components/ScoreGauge";
import { ViabilityRadar } from "@/components/ViabilityRadar";
import { normalizeScore, type HistoryEntry, type UnitEconResult } from "@/types";

type ExperimentStatus = "pending" | "passed" | "failed";

interface VerdictViewProps {
  entry: HistoryEntry;
  overviewSim: UnitEconResult;
  onCycleExperimentStatus: (idx: number) => void;
  onOpenEconomics: () => void;
  onOpenCoach: () => void;
}

export function VerdictView({
  entry,
  overviewSim,
  onCycleExperimentStatus,
  onOpenEconomics,
  onOpenCoach,
}: VerdictViewProps) {
  const report = entry.report;
  const breakdown = report.advisor?.viability_assessment?.scoring_breakdown ?? {};
  const breakdownItems = Object.entries(breakdown)
    .map(([dim, raw]) => ({ dim: dim.replace(/_/g, " "), val: normalizeScore(raw) }))
    .filter((item): item is { dim: string; val: number } => item.val !== null);

  const experiments = report.advisor?.validation_experiments ?? [];
  const passedCount = experiments.filter(
    (_, idx) => (entry.experimentStatuses?.[idx] ?? "pending") === "passed"
  ).length;
  const deriskPct = experiments.length > 0 ? Math.round((passedCount / experiments.length) * 100) : 0;

  const killer = report.advisor?.first_rejection_risk;
  const ideaAnatomy = report.market_analysis?.idea_understanding;
  const ventureThesis =
    (report.advisor?.executive_summary?.venture_thesis as string | undefined) ||
    (report.advisor?.executive_summary?.overall_assessment as string | undefined);

  const hasAnatomyDetails = Boolean(
    ideaAnatomy &&
      (ideaAnatomy.what_it_does ||
        ideaAnatomy.problem_solved ||
        ideaAnatomy.value_proposition ||
        ideaAnatomy.revenue_logic ||
        ideaAnatomy.buyer_vs_user ||
        ideaAnatomy.why_now ||
        (ideaAnatomy.key_assumptions && ideaAnatomy.key_assumptions.length > 0))
  );

  return (
    <div className="space-y-6">
      {/* Executive Lead: Thesis + 3 Key Figures + Precision Score Dial */}
      <section className="vl-sheet p-5 sm:p-7">
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_224px] lg:gap-10">
          <div className="min-w-0 space-y-6">
            <div className="space-y-2">
              <h2 className="text-[14px] font-semibold text-[var(--muted)]">Executive verdict</h2>
              <p className="max-w-[66ch] text-[17px] leading-[1.55] font-medium tracking-[-0.015em] text-[var(--text)] sm:text-[18.5px]">
                {ventureThesis || report.idea}
              </p>
            </div>

            <div className="vl-hairline-t grid grid-cols-1 gap-5 pt-5 sm:grid-cols-3 sm:gap-6">
              <div>
                <div className="text-[12.5px] font-medium text-[var(--muted)]">
                  Customer value vs. cost
                </div>
                <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
                  {overviewSim.ltv_cac_ratio !== null ? `${overviewSim.ltv_cac_ratio}x` : "—"}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--faint)]">
                  {overviewSim.ltv_cac_ratio !== null && overviewSim.ltv_cac_ratio >= 3
                    ? "LTV:CAC above 3.0× bar"
                    : overviewSim.ltv_cac_ratio !== null
                    ? "LTV:CAC below 3.0× bar"
                    : "LTV:CAC pending data"}
                </div>
              </div>

              <div className="sm:border-l sm:border-[var(--rule)] sm:pl-6">
                <div className="text-[12.5px] font-medium text-[var(--muted)]">
                  CAC payback period
                </div>
                <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
                  {overviewSim.payback_months !== null ? `${overviewSim.payback_months} mo` : "—"}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--faint)]">
                  {overviewSim.cashflow_positive_month
                    ? `Cashflow positive month ${overviewSim.cashflow_positive_month}`
                    : "Cashflow negative through month 24"}
                </div>
              </div>

              <div className="sm:border-l sm:border-[var(--rule)] sm:pl-6">
                <div className="text-[12.5px] font-medium text-[var(--muted)]">
                  Break-even customers
                </div>
                <div className="tabular mt-1 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-[var(--text)]">
                  {overviewSim.breakeven_customers !== null
                    ? overviewSim.breakeven_customers.toLocaleString()
                    : "—"}
                </div>
                <button
                  type="button"
                  onClick={onOpenEconomics}
                  className="mt-0.5 inline-flex cursor-pointer items-center gap-1 text-[12px] font-medium text-[var(--brand)] hover:underline"
                >
                  Open economics tab
                  <ArrowRight className="size-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-center lg:border-l lg:border-[var(--rule)] lg:pl-8">
            <ScoreGauge
              score={report.viability_score}
              label={report.viability_label}
              runKey={entry.id}
            />
          </div>
        </div>
      </section>

      {/* Equal-Height Paired Row: Pre-Mortem Risk ↔ Validation Tests */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <section className="vl-sheet flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text)]">What breaks first</h2>
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pill-negative-bg)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--pill-negative-ink)]">
              <AlertTriangle className="size-3" />
              Top risk
            </span>
          </div>

          {killer ? (
            <div className="mt-4 flex flex-1 flex-col gap-4">
              <div className="text-[16.5px] leading-snug font-semibold text-[var(--text)]">
                {killer.primary_killer || "Unspecified"}
              </div>
              {killer.why_it_kills && (
                <p className="max-w-[60ch] text-[14px] leading-relaxed text-[var(--muted)]">
                  {killer.why_it_kills}
                </p>
              )}
              {killer.evidence_needed_to_disprove && (
                <div className="vl-plane p-3.5">
                  <div className="text-[12px] font-semibold text-[var(--text)]">
                    Evidence that disproves it
                  </div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[var(--muted)]">
                    {killer.evidence_needed_to_disprove}
                  </p>
                </div>
              )}
              <div className="vl-hairline-t mt-auto pt-3">
                <button
                  type="button"
                  onClick={onOpenCoach}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[var(--brand)] hover:underline"
                >
                  Ask Coach how to de-risk this
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[14px] text-[var(--muted)]">
              No pre-mortem risk was returned for this run.
            </p>
          )}
        </section>

        <section className="vl-sheet flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Validation tests to run next
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                Select a status pill to cycle between queued, passed, and failed.
              </p>
            </div>
            <span className="tabular text-[12.5px] font-semibold text-[var(--brand)]">
              {passedCount}/{experiments.length} passed ({deriskPct}%)
            </span>
          </div>

          {experiments.length > 0 && (
            <div
              role="progressbar"
              aria-valuenow={deriskPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Validation test completion"
              className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]"
            >
              <div
                className="h-full origin-left rounded-full bg-[var(--positive)] transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${deriskPct / 100})` }}
              />
            </div>
          )}

          {experiments.length > 0 ? (
            <ul className="divide-y divide-[var(--rule)]">
              {experiments.map((exp, idx) => {
                const status: ExperimentStatus = entry.experimentStatuses?.[idx] ?? "pending";
                const statusUI =
                  status === "passed"
                    ? {
                        label: "Passed",
                        icon: CheckCircle2,
                        cls: "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]",
                      }
                    : status === "failed"
                    ? {
                        label: "Failed",
                        icon: XCircle,
                        cls: "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]",
                      }
                    : {
                        label: "Queued",
                        icon: Circle,
                        cls: "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]",
                      };
                const StatusIcon = statusUI.icon;
                return (
                  <li
                    key={idx}
                    className="grid gap-3 py-3.5 first:pt-2 last:pb-0 sm:grid-cols-[68px_minmax(0,1fr)_auto] sm:items-start"
                  >
                    <div className="pt-0.5">
                      {exp.side_tested ? (
                        <span className="inline-flex w-full justify-center rounded bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-ink)] sm:w-auto sm:min-w-[60px]">
                          {exp.side_tested}
                        </span>
                      ) : (
                        <span className="inline-flex rounded bg-[var(--raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                          Test
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="text-[14px] leading-snug font-medium text-[var(--text)]">
                        {exp.experiment}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[12.5px]">
                        {exp.target_metric && (
                          <span className="text-[var(--muted)]">Metric: {exp.target_metric}</span>
                        )}
                        {exp.pass_threshold && (
                          <span className="font-medium text-[var(--positive)]">
                            Pass: {exp.pass_threshold}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCycleExperimentStatus(idx)}
                      className={`vl-press inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-semibold sm:justify-start ${statusUI.cls}`}
                    >
                      <StatusIcon className="size-3.5" />
                      {statusUI.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[14px] text-[var(--muted)]">No validation experiments were listed.</p>
          )}
        </section>
      </div>

      {/* Six-Pillar Viability Profile */}
      <section className="vl-sheet p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--text)]">Viability breakdown</h2>
          <span className="text-[12.5px] text-[var(--muted)]">
            Hover or focus a pillar to inspect it on the chart
          </span>
        </div>
        <ViabilityRadar items={breakdownItems} />
      </section>

      {/* Idea Anatomy & Key Assumptions */}
      {hasAnatomyDetails && ideaAnatomy && (
        <section className="vl-sheet p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text)]">
              Idea anatomy and assumptions
            </h2>
            {ideaAnatomy.market_category && (
              <span className="text-[12.5px] font-medium text-[var(--brand)]">
                {ideaAnatomy.market_category}
                {ideaAnatomy.sub_vertical ? ` / ${ideaAnatomy.sub_vertical}` : ""}
              </span>
            )}
          </div>

          <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2 lg:grid-cols-3">
            {ideaAnatomy.what_it_does && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">What it does</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.what_it_does}
                </dd>
              </div>
            )}
            {ideaAnatomy.problem_solved && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">Problem solved</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.problem_solved}
                </dd>
              </div>
            )}
            {ideaAnatomy.value_proposition && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">Value proposition</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.value_proposition}
                </dd>
              </div>
            )}
            {ideaAnatomy.buyer_vs_user && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">Buyer vs. user</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.buyer_vs_user}
                </dd>
              </div>
            )}
            {ideaAnatomy.revenue_logic && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">Revenue logic</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.revenue_logic}
                </dd>
              </div>
            )}
            {ideaAnatomy.why_now && (
              <div>
                <dt className="text-[12px] font-medium text-[var(--muted)]">Why now</dt>
                <dd className="mt-1 text-[13.5px] leading-relaxed text-[var(--text)]">
                  {ideaAnatomy.why_now}
                </dd>
              </div>
            )}
          </dl>

          {ideaAnatomy.key_assumptions && ideaAnatomy.key_assumptions.length > 0 && (
            <div className="vl-hairline-t mt-5 pt-4">
              <div className="mb-2 text-[12px] font-semibold text-[var(--muted)]">
                Key assumptions made by the analyst
              </div>
              <ul className="grid gap-2 md:grid-cols-2">
                {ideaAnatomy.key_assumptions.map((assumption, idx) => (
                  <li
                    key={idx}
                    className="vl-plane flex items-start gap-2.5 px-3 py-2 text-[13px] text-[var(--text)]"
                  >
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--warning)]" />
                    <span>{assumption}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
