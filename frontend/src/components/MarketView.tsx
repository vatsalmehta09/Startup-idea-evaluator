import { CheckCircle2, ExternalLink, HelpCircle } from "lucide-react";
import { DemandSupplyDiagram } from "@/components/DemandSupplyDiagram";
import { StructuredDetails } from "@/components/StructuredDetails";
import { domainFromUrl } from "@/lib/formatters";
import type { EvaluationReport, MarketSize } from "@/types";

interface MarketViewProps {
  report: EvaluationReport;
}

interface DirectCompetitor {
  name?: string;
  strengths?: string;
  weaknesses?: string;
}

interface IndirectCompetitor {
  name?: string;
  threat_level?: string;
}

function threatBadgeClass(level?: string) {
  const l = (level ?? "").toLowerCase();
  if (l.includes("high")) return "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]";
  if (l.includes("medium")) return "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]";
  return "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]";
}

function confidenceBadgeClass(confidence?: string) {
  const c = (confidence ?? "").toLowerCase();
  if (c.includes("high")) return "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]";
  if (c.includes("medium")) return "bg-[var(--brand-soft)] text-[var(--brand-ink)]";
  return "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]";
}

const SIZE_WIDTHS = {
  tam: 1,
  sam: 0.58,
  som: 0.28,
} as const;

export function MarketView({ report }: MarketViewProps) {
  const m = report.market_analysis ?? {};
  const summary = (m.market_summary ?? {}) as {
    market_size?: MarketSize | string;
    market_maturity?: string;
    growth_potential?: string;
    market_trends?: string[];
  };
  const structuredSize =
    summary.market_size && typeof summary.market_size === "object"
      ? (summary.market_size as MarketSize)
      : null;
  const comps = (m.competitors ?? {}) as {
    direct_competitors?: DirectCompetitor[];
    indirect_competitors?: IndirectCompetitor[];
    competitive_landscape?: string;
  };
  const segments = (m.customer_segments ?? {}) as {
    primary_segment?: {
      description?: string;
      size?: string;
      pain_points?: string[];
      willingness_to_pay?: string;
    };
    secondary_segments?: Array<{ description?: string; size?: string }>;
  };
  const evidence = (m.evidence_notes ?? {}) as {
    verified_from_search?: unknown;
    estimated_by_model?: unknown;
  };

  const extraMarketKeys = Object.fromEntries(
    Object.entries(m).filter(
      ([k]) =>
        ![
          "idea_understanding",
          "demand_dynamics",
          "supply_dynamics",
          "demand_supply_balance",
          "market_summary",
          "competitors",
          "customer_segments",
          "evidence_notes",
        ].includes(k)
    )
  );

  return (
    <div className="space-y-6">
      <DemandSupplyDiagram
        ideaUnderstanding={m.idea_understanding}
        demand={m.demand_dynamics}
        supply={m.supply_dynamics}
        balance={m.demand_supply_balance}
        fallbackBusinessModel={report.business_model}
      />

      {/* Equal-Height Paired Row: Market Sizing ↔ Target Buyer Persona */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <section className="vl-sheet flex min-w-0 flex-col space-y-5 p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Market sizing and tailwinds
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                Bottom-up estimate from reachable buyers, price, and frequency.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {structuredSize?.confidence && (
                <span
                  className={`rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${confidenceBadgeClass(
                    structuredSize.confidence
                  )}`}
                >
                  {structuredSize.confidence} confidence
                </span>
              )}
              {summary.market_maturity && (
                <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text)]">
                  {summary.market_maturity} market
                </span>
              )}
            </div>
          </div>

          {structuredSize ? (
            <div className="space-y-4">
              <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
                {(["tam", "sam", "som"] as const).map((tier) => (
                  <div
                    key={tier}
                    className="grid grid-cols-[52px_100px_minmax(0,1fr)] items-center gap-3 py-3"
                  >
                    <span className="mono text-[12px] font-medium uppercase text-[var(--brand)]">
                      {tier}
                    </span>
                    <span className="tabular text-[15.5px] font-semibold text-[var(--text)]">
                      {structuredSize[tier] || "—"}
                    </span>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--active)]">
                      <div
                        className="h-full origin-left rounded-full bg-[var(--brand)]"
                        style={{
                          transform: `scaleX(${SIZE_WIDTHS[tier]})`,
                          opacity: tier === "tam" ? 0.35 : tier === "sam" ? 0.65 : 1,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {structuredSize.method && (
                <div className="vl-plane p-3.5">
                  <div className="mb-1 text-[11.5px] font-semibold text-[var(--muted)]">
                    Sizing formula and inputs
                  </div>
                  <p className="mono text-[12px] leading-relaxed text-[var(--text)]">
                    {structuredSize.method}
                  </p>
                </div>
              )}
            </div>
          ) : (
            typeof summary.market_size === "string" && (
              <div className="vl-plane p-4 text-[13.5px] leading-relaxed text-[var(--text)]">
                {summary.market_size}
              </div>
            )
          )}

          {summary.growth_potential && (
            <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">
              <span className="font-semibold text-[var(--text)]">Growth thesis: </span>
              {summary.growth_potential}
            </p>
          )}

          {summary.market_trends && summary.market_trends.length > 0 && (
            <div className="vl-hairline-t mt-auto space-y-2 pt-4">
              <div className="text-[12px] font-semibold text-[var(--muted)]">Structural trends</div>
              <ul className="space-y-1.5 text-[13px] text-[var(--text)]">
                {summary.market_trends.map((trend, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                    <span>{trend}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="vl-sheet flex min-w-0 flex-col space-y-4 p-5 sm:p-6 lg:col-span-5">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text)]">Target buyer persona</h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Primary paying segment, budget signal, and urgent triggers.
            </p>
          </div>

          {segments.primary_segment ? (
            <div className="flex flex-1 flex-col gap-4">
              <p className="text-[13.5px] leading-relaxed text-[var(--text)]">
                {segments.primary_segment.description}
              </p>

              <dl className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
                {segments.primary_segment.size && (
                  <div className="py-2.5">
                    <dt className="text-[12px] font-medium text-[var(--muted)]">Segment scale</dt>
                    <dd className="mt-0.5 text-[13.5px] font-medium text-[var(--text)]">
                      {segments.primary_segment.size}
                    </dd>
                  </div>
                )}
                {segments.primary_segment.willingness_to_pay && (
                  <div className="py-2.5">
                    <dt className="text-[12px] font-medium text-[var(--muted)]">
                      Willingness to pay
                    </dt>
                    <dd className="mt-0.5 text-[13.5px] font-semibold text-[var(--positive)]">
                      {segments.primary_segment.willingness_to_pay}
                    </dd>
                  </div>
                )}
              </dl>

              {segments.primary_segment.pain_points &&
                segments.primary_segment.pain_points.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-semibold text-[var(--muted)]">
                      Urgent pain points
                    </div>
                    <ul className="space-y-1.5 text-[13px] text-[var(--muted)]">
                      {segments.primary_segment.pain_points.map((p, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--warning)]" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {segments.secondary_segments && segments.secondary_segments.length > 0 && (
                <div className="vl-hairline-t mt-auto space-y-2 pt-3">
                  <div className="text-[12px] font-semibold text-[var(--muted)]">
                    Secondary segments
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-[var(--muted)]">
                    {segments.secondary_segments.map((seg, idx) => (
                      <li key={idx}>
                        <span className="font-medium text-[var(--text)]">{seg.description}</span>
                        {seg.size ? ` — ${seg.size}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[13.5px] text-[var(--muted)]">
              Buyer segment data is pending evaluation.
            </p>
          )}
        </section>
      </div>

      {/* Competitive Landscape Table */}
      {(comps.direct_competitors?.length || comps.indirect_competitors?.length) && (
        <section className="vl-sheet p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text)]">Competitive landscape</h2>
            {comps.competitive_landscape && (
              <span className="max-w-[60ch] text-[13px] text-[var(--muted)]">
                {comps.competitive_landscape}
              </span>
            )}
          </div>

          {comps.direct_competitors && comps.direct_competitors.length > 0 && (
            <div className="vl-scroll overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-start text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[12px] font-medium text-[var(--muted)]">
                    <th className="w-[180px] py-2.5 pr-4">Competitor</th>
                    <th className="py-2.5 px-4">Strengths</th>
                    <th className="py-2.5 pl-4">Gaps and weaknesses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)]">
                  {comps.direct_competitors.map((c, idx) => (
                    <tr key={idx}>
                      <td className="py-3.5 pr-4 align-top font-semibold text-[var(--text)]">
                        {c.name || "Competitor"}
                      </td>
                      <td className="py-3.5 px-4 align-top leading-relaxed text-[var(--muted)]">
                        {c.strengths || "—"}
                      </td>
                      <td className="py-3.5 pl-4 align-top leading-relaxed text-[var(--text)]">
                        {c.weaknesses || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {comps.indirect_competitors && comps.indirect_competitors.length > 0 && (
            <div className="vl-hairline-t mt-4 flex flex-wrap items-center gap-2 pt-4">
              <span className="mr-1 text-[12px] font-semibold text-[var(--muted)]">
                Indirect threats
              </span>
              {comps.indirect_competitors.map((ic, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--raised)] px-2.5 py-1 text-[12.5px] text-[var(--text)]"
                >
                  <span>{ic.name}</span>
                  {ic.threat_level && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${threatBadgeClass(
                        ic.threat_level
                      )}`}
                    >
                      {ic.threat_level}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Equal-Height Paired Row: Citations ↔ Evidence Discipline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <section className="vl-sheet flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-6">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Verified search citations
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                External sources pulled during evaluation.
              </p>
            </div>
            <span className="tabular text-[12.5px] font-medium text-[var(--muted)]">
              {report.sources?.length ?? 0} source{(report.sources?.length ?? 0) === 1 ? "" : "s"}
            </span>
          </div>

          {report.sources?.length > 0 ? (
            <ul className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
              {report.sources.map((s, i) => (
                <li key={i}>
                  <a
                    href={s.link}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start justify-between gap-3 py-3 transition-colors hover:bg-[var(--raised)]"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[var(--text)] group-hover:text-[var(--brand)]">
                        {s.title || s.link}
                      </div>
                      <div className="mt-0.5 truncate text-[12px] text-[var(--faint)]">
                        {domainFromUrl(s.link)}
                      </div>
                    </div>
                    <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-[var(--muted)] group-hover:text-[var(--brand)]" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13.5px] text-[var(--muted)]">
              No web citations were attached to this run.
            </p>
          )}
        </section>

        <section className="vl-sheet flex min-w-0 flex-col space-y-4 p-5 sm:p-6 lg:col-span-6">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text)]">Evidence discipline</h2>
            <p className="mt-0.5 text-[13px] text-[var(--muted)]">
              Separates verified findings from model estimates.
            </p>
          </div>

          {Boolean(evidence.verified_from_search) && (
            <div className="vl-plane p-4">
              <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--positive)]">
                <CheckCircle2 className="size-3.5" />
                Backed by search
              </div>
              <StructuredDetails data={evidence.verified_from_search} />
            </div>
          )}

          {Boolean(evidence.estimated_by_model) && (
            <div className="vl-plane p-4">
              <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--warning)]">
                <HelpCircle className="size-3.5" />
                Model estimates (verify before spending)
              </div>
              <StructuredDetails data={evidence.estimated_by_model} />
            </div>
          )}

          {!evidence.verified_from_search && !evidence.estimated_by_model && (
            <p className="text-[13.5px] text-[var(--muted)]">
              No separate evidence notes were returned for this evaluation.
            </p>
          )}

          {Object.keys(extraMarketKeys).length > 0 && (
            <div className="vl-hairline-t pt-3">
              <StructuredDetails data={extraMarketKeys} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
