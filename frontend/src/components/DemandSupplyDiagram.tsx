import { useState } from "react";
import { ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
import type {
  DemandDynamics,
  DemandSupplyBalance,
  IdeaUnderstanding,
  SupplyDynamics,
} from "@/types";

interface DemandSupplyDiagramProps {
  ideaUnderstanding?: IdeaUnderstanding;
  demand?: DemandDynamics;
  supply?: SupplyDynamics;
  balance?: DemandSupplyBalance;
  fallbackBusinessModel?: string;
}

function constraintBadgeClasses(constraint?: string) {
  const c = (constraint ?? "").toLowerCase();
  if (c.includes("supply")) return "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]";
  if (c.includes("cold start") || c.includes("two-sided")) {
    return "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]";
  }
  return "bg-[var(--brand-soft)] text-[var(--brand-ink)]";
}

export function DemandSupplyDiagram({
  ideaUnderstanding,
  demand,
  supply,
  balance,
}: DemandSupplyDiagramProps) {
  const [showDetails, setShowDetails] = useState(true);
  if (!ideaUnderstanding && !demand && !supply && !balance) return null;

  return (
    <section className="vl-sheet p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-[var(--text)]">
            Demand and supply equilibrium
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            Who pulls the product, what fulfills value, and where throughput stalls first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {balance?.primary_constraint && (
            <span
              className={`inline-flex items-center rounded-md px-2.5 py-1 text-[12px] font-semibold ${constraintBadgeClasses(
                balance.primary_constraint
              )}`}
            >
              {balance.primary_constraint}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="vl-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--control)]"
          >
            {showDetails ? (
              <>
                Compact view <ChevronUp className="size-3.5" />
              </>
            ) : (
              <>
                Show evidence <ChevronDown className="size-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Top-aligned 3-column hairline-divided ledger (no stretched empty gray voids) */}
      {(demand || supply || balance) && (
        <div className="grid grid-cols-1 gap-6 border-t border-[var(--rule)] pt-5 lg:grid-cols-[minmax(0,1fr)_272px_minmax(0,1fr)] lg:gap-0 lg:divide-x lg:divide-[var(--rule)]">
          {/* Demand Pull */}
          <div className="flex min-w-0 flex-col space-y-3.5 lg:pr-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[var(--text)]">Demand pull</h3>
              {demand?.urgency && (
                <span className="rounded bg-[var(--brand-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--brand-ink)]">
                  {demand.urgency} urgency
                </span>
              )}
            </div>

            <p className="text-[13.5px] leading-relaxed text-[var(--text)]">
              {demand?.willingness_to_pay_signal ||
                demand?.buying_triggers?.[0] ||
                "Demand drivers pending evaluation."}
            </p>

            {(demand?.demand_type || demand?.frequency) && (
              <p className="text-[12.5px] text-[var(--muted)]">
                {[demand.demand_type, demand.frequency].filter(Boolean).join(" — ")}
              </p>
            )}

            {demand?.buying_triggers && demand.buying_triggers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-[var(--muted)]">Buying triggers</div>
                <ul className="space-y-1 text-[13px] text-[var(--text)]">
                  {demand.buying_triggers.slice(0, 3).map((t, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showDetails && demand?.demand_evidence && demand.demand_evidence.length > 0 && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--muted)]">
                  Observable demand evidence
                </div>
                <ul className="space-y-1 text-[13px] text-[var(--muted)]">
                  {demand.demand_evidence.map((e, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--positive)]" />
                      <span>{e}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showDetails && demand?.demand_risks && demand.demand_risks.length > 0 && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--negative)]">Demand risks</div>
                <ul className="space-y-1 text-[12.5px] text-[var(--muted)]">
                  {demand.demand_risks.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--negative)]" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showDetails && demand?.substitutes && demand.substitutes.length > 0 && (
              <div>
                <div className="mb-1.5 text-[12px] font-medium text-[var(--muted)]">Substitutes</div>
                <div className="flex flex-wrap gap-1.5">
                  {demand.substitutes.map((sub, i) => (
                    <span
                      key={i}
                      className="rounded bg-[var(--raised)] px-2 py-0.5 text-[12px] text-[var(--text)]"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {demand?.acquisition_channels && demand.acquisition_channels.length > 0 && (
              <div className="mt-auto pt-1">
                <div className="mb-1.5 text-[12px] font-medium text-[var(--muted)]">Channels</div>
                <div className="flex flex-wrap gap-1.5">
                  {demand.acquisition_channels.map((ch, i) => (
                    <span
                      key={i}
                      className="rounded bg-[var(--raised)] px-2 py-0.5 text-[12px] text-[var(--muted)]"
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Center Equilibrium Column (top-aligned, crisp nested-free rhythm) */}
          <div className="flex min-w-0 flex-col space-y-4 lg:px-6">
            <h3 className="text-[14px] font-semibold text-[var(--text)]">Binding constraint</h3>

            <div className="vl-plane space-y-2.5 p-3.5">
              <div className="text-[15px] leading-snug font-semibold text-[var(--text)]">
                {balance?.primary_constraint || "Two-sided balance"}
              </div>
              {balance?.unit_throughput_metric && (
                <div className="mono rounded-md bg-[var(--surface)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[var(--brand)]">
                  {balance.unit_throughput_metric}
                </div>
              )}
            </div>

            {balance?.constraint_explanation && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--muted)]">Why it binds</div>
                <p className="text-[13px] leading-relaxed text-[var(--muted)]">
                  {balance.constraint_explanation}
                </p>
              </div>
            )}

            {balance?.equilibrium_mechanism && (
              <div className="vl-hairline-t space-y-1 pt-3.5">
                <div className="text-[12px] font-medium text-[var(--muted)]">
                  How to balance both sides
                </div>
                <p className="text-[13px] leading-relaxed text-[var(--text)]">
                  {balance.equilibrium_mechanism}
                </p>
              </div>
            )}

            {showDetails && ideaUnderstanding?.current_workaround && (
              <div className="vl-hairline-t space-y-1 pt-3.5">
                <div className="text-[12px] font-medium text-[var(--muted)]">
                  Current workaround
                </div>
                <p className="text-[13px] leading-relaxed text-[var(--muted)]">
                  {ideaUnderstanding.current_workaround}
                </p>
              </div>
            )}
          </div>

          {/* Supply Engine */}
          <div className="flex min-w-0 flex-col space-y-3.5 lg:pl-6">
            <h3 className="text-[14px] font-semibold text-[var(--text)]">Supply and fulfillment</h3>

            <p className="text-[13.5px] leading-relaxed text-[var(--text)]">
              {supply?.fulfillment_mechanism || "Fulfillment engine pending evaluation."}
            </p>

            {supply?.cold_start_requirement && (
              <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
                <span className="font-medium text-[var(--text)]">Cold-start floor: </span>
                {supply.cold_start_requirement}
              </p>
            )}

            {showDetails && supply?.supplier_incentives_or_cogs && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--muted)]">
                  Incentives / COGS
                </div>
                <p className="text-[13px] leading-relaxed text-[var(--text)]">
                  {supply.supplier_incentives_or_cogs}
                </p>
              </div>
            )}

            {showDetails && supply?.supply_sources && supply.supply_sources.length > 0 && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--muted)]">Supply sources</div>
                <ul className="space-y-1 text-[13px] text-[var(--text)]">
                  {supply.supply_sources.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {supply?.capacity_and_bottlenecks && supply.capacity_and_bottlenecks.length > 0 && (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[var(--muted)]">
                  Capacity bottlenecks
                </div>
                <ul className="space-y-1 text-[13px] text-[var(--muted)]">
                  {supply.capacity_and_bottlenecks.slice(0, 3).map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--warning)]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {supply?.leakage_or_dependency_risk && (
              <div className="vl-plane mt-auto flex items-start gap-2 p-3 text-[12.5px] leading-snug text-[var(--muted)]">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--negative)]" />
                <span>{supply.leakage_or_dependency_risk}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
