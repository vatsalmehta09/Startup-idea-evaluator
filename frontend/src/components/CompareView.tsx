import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Award, GitCompare, Trash2 } from "lucide-react";
import { shortTitle, statusPillClasses } from "@/lib/formatters";
import {
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  normalizeScore,
  type HistoryEntry,
  type MarketSize,
} from "@/types";

interface CompareViewProps {
  history: HistoryEntry[];
  activeId: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

type SortKey = "score" | "ltv_cac" | "payback" | "breakeven";

function marketSizeLabel(entry: HistoryEntry): string {
  const ms = entry.report.market_analysis?.market_summary?.market_size as
    | MarketSize
    | string
    | undefined;
  if (!ms) return "—";
  if (typeof ms === "string") return ms;
  return [ms.som && `SOM ${ms.som}`, ms.tam && `TAM ${ms.tam}`].filter(Boolean).join(" / ") || "—";
}

export function CompareView({ history, activeId, onSelect, onDelete }: CompareViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [sortAsc, setSortAsc] = useState(false);
  const [showHeadToHead, setShowHeadToHead] = useState(false);

  const enriched = useMemo(
    () =>
      history.map((entry) => ({
        entry,
        sim: computeUnitEconomics(extractUnitEconomicsSeed(entry.report), 24),
        score: entry.report.viability_score,
      })),
    [history]
  );

  const sorted = useMemo(() => {
    const dir = sortAsc ? 1 : -1;
    return [...enriched].sort((a, b) => {
      const val = (item: (typeof enriched)[number]) => {
        if (sortKey === "score") return item.score ?? -Infinity;
        if (sortKey === "ltv_cac") return item.sim.ltv_cac_ratio ?? -Infinity;
        if (sortKey === "payback") return item.sim.payback_months ?? Infinity;
        return item.sim.breakeven_customers ?? Infinity;
      };
      return (val(a) - val(b)) * dir;
    });
  }, [enriched, sortKey, sortAsc]);

  const leader = [...enriched].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];

  const [leftId, setLeftId] = useState<string>(sorted[0]?.entry.id ?? "");
  const [rightId, setRightId] = useState<string>(sorted[1]?.entry.id ?? sorted[0]?.entry.id ?? "");

  const leftItem = enriched.find((x) => x.entry.id === leftId) ?? sorted[0];
  const rightItem = enriched.find((x) => x.entry.id === rightId) ?? sorted[1] ?? sorted[0];

  const toggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortAsc((v) => !v);
      return;
    }
    setSortKey(nextKey);
    setSortAsc(nextKey === "payback" || nextKey === "breakeven");
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortAsc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />;
  };

  const pillarKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of [leftItem, rightItem]) {
      if (!item) continue;
      Object.keys(item.entry.report.advisor?.viability_assessment?.scoring_breakdown ?? {}).forEach(
        (k) => keys.add(k)
      );
    }
    return [...keys];
  }, [leftItem, rightItem]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-[var(--text)]">
            Portfolio comparison
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Rank evaluated pitches across viability, unit economics, and binding bottlenecks.
          </p>
        </div>

        {history.length >= 2 && (
          <button
            type="button"
            aria-pressed={showHeadToHead}
            onClick={() => setShowHeadToHead((v) => !v)}
            className={`vl-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border px-3.5 text-[13px] font-medium ${
              showHeadToHead
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--control)]"
            }`}
          >
            <GitCompare className="size-3.5" />
            {showHeadToHead ? "Hide head-to-head" : "Compare 2 side-by-side"}
          </button>
        )}
      </div>

      {/* Leader summary */}
      {leader && (
        <section className="vl-sheet flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <Award className="mt-0.5 size-5 shrink-0 text-[var(--brand)]" />
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--muted)]">
                Highest conviction pitch
              </div>
              <div className="truncate text-[19px] font-semibold text-[var(--text)]">
                {shortTitle(leader.entry.report)}
              </div>
              <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                {[
                  leader.entry.report.stage,
                  leader.entry.report.business_model,
                  leader.entry.report.market_analysis?.demand_supply_balance?.primary_constraint,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[12px] text-[var(--muted)]">Score</div>
              <div className="tabular text-[26px] leading-none font-semibold text-[var(--positive)]">
                {leader.score !== null ? `${leader.score}/10` : "—"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelect(leader.entry.id)}
              className="vl-press h-9 cursor-pointer rounded-[8px] bg-[var(--primary)] px-4 text-[13px] font-semibold text-[var(--primary-ink)] hover:opacity-90"
            >
              Open dossier
            </button>
          </div>
        </section>
      )}

      {/* Optional Head-to-Head Delta Panel */}
      {showHeadToHead && leftItem && rightItem && (
        <section className="vl-sheet space-y-5 p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="compare-left" className="text-[12px] font-medium text-[var(--muted)]">
                Venture A
              </label>
              <select
                id="compare-left"
                value={leftItem.entry.id}
                onChange={(e) => setLeftId(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[var(--control)] bg-[var(--surface)] px-3 text-[13.5px] font-medium text-[var(--text)]"
              >
                {sorted.map(({ entry }) => (
                  <option key={entry.id} value={entry.id}>
                    {shortTitle(entry.report)} ({entry.report.viability_score ?? "—"}/10)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="compare-right" className="text-[12px] font-medium text-[var(--muted)]">
                Venture B
              </label>
              <select
                id="compare-right"
                value={rightItem.entry.id}
                onChange={(e) => setRightId(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[var(--control)] bg-[var(--surface)] px-3 text-[13.5px] font-medium text-[var(--text)]"
              >
                {sorted.map(({ entry }) => (
                  <option key={entry.id} value={entry.id}>
                    {shortTitle(entry.report)} ({entry.report.viability_score ?? "—"}/10)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-[12px] font-medium text-[var(--muted)]">
                  <th className="py-2 pr-4">Metric</th>
                  <th className="py-2 px-4">{shortTitle(leftItem.entry.report)}</th>
                  <th className="py-2 pl-4">{shortTitle(rightItem.entry.report)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">Viability</td>
                  <td className="tabular py-2.5 px-4 font-semibold">
                    {leftItem.score ?? "—"}/10
                  </td>
                  <td className="tabular py-2.5 pl-4 font-semibold">
                    {rightItem.score ?? "—"}/10
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">Binding constraint</td>
                  <td className="py-2.5 px-4">
                    {leftItem.entry.report.market_analysis?.demand_supply_balance
                      ?.primary_constraint || "—"}
                  </td>
                  <td className="py-2.5 pl-4">
                    {rightItem.entry.report.market_analysis?.demand_supply_balance
                      ?.primary_constraint || "—"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">Market size</td>
                  <td className="py-2.5 px-4">{marketSizeLabel(leftItem.entry)}</td>
                  <td className="py-2.5 pl-4">{marketSizeLabel(rightItem.entry)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">LTV : CAC</td>
                  <td className="tabular py-2.5 px-4">
                    {leftItem.sim.ltv_cac_ratio !== null ? `${leftItem.sim.ltv_cac_ratio}x` : "—"}
                  </td>
                  <td className="tabular py-2.5 pl-4">
                    {rightItem.sim.ltv_cac_ratio !== null ? `${rightItem.sim.ltv_cac_ratio}x` : "—"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--muted)]">CAC payback</td>
                  <td className="tabular py-2.5 px-4">
                    {leftItem.sim.payback_months !== null ? `${leftItem.sim.payback_months} mo` : "—"}
                  </td>
                  <td className="tabular py-2.5 pl-4">
                    {rightItem.sim.payback_months !== null
                      ? `${rightItem.sim.payback_months} mo`
                      : "—"}
                  </td>
                </tr>
                {pillarKeys.map((pk) => {
                  const lv = normalizeScore(
                    leftItem.entry.report.advisor?.viability_assessment?.scoring_breakdown?.[pk]
                  );
                  const rv = normalizeScore(
                    rightItem.entry.report.advisor?.viability_assessment?.scoring_breakdown?.[pk]
                  );
                  return (
                    <tr key={pk}>
                      <td className="py-2.5 pr-4 capitalize text-[var(--muted)]">
                        {pk.replace(/_/g, " ")}
                      </td>
                      <td className="tabular py-2.5 px-4">{lv !== null ? lv.toFixed(1) : "—"}</td>
                      <td className="tabular py-2.5 pl-4">{rv !== null ? rv.toFixed(1) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sortable Portfolio Table (keyboard accessible rows) */}
      <section className="vl-sheet overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--raised)] text-[12px] font-medium text-[var(--muted)]">
              <th className="px-4 py-3">Venture</th>
              <th className="px-4 py-3">Model and constraint</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("ltv_cac")}
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text)]"
                >
                  LTV : CAC {renderSortIcon("ltv_cac")}
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("payback")}
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text)]"
                >
                  Payback {renderSortIcon("payback")}
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("breakeven")}
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text)]"
                >
                  Break-even {renderSortIcon("breakeven")}
                </button>
              </th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("score")}
                  className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text)]"
                >
                  Viability {renderSortIcon("score")}
                </button>
              </th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule)]">
            {sorted.map(({ entry, sim, score }) => {
              const isCurrent = entry.id === activeId;
              const pct = Math.max(0.02, Math.min(1, (score ?? 0) / 10));
              return (
                <tr
                  key={entry.id}
                  tabIndex={0}
                  onClick={() => onSelect(entry.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(entry.id);
                    }
                  }}
                  className={`cursor-pointer transition-colors hover:bg-[var(--raised)] focus-visible:bg-[var(--brand-soft)] focus-visible:outline-none ${
                    isCurrent ? "bg-[var(--brand-soft)]/60" : ""
                  }`}
                >
                  <td className="max-w-xs px-4 py-3.5">
                    <div className="font-semibold text-[var(--text)]">
                      {shortTitle(entry.report)}
                      {entry.isSample ? (
                        <span className="ml-1.5 text-[11.5px] font-normal text-[var(--muted)]">
                          (sample)
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[12.5px] text-[var(--muted)]">
                      {entry.report.idea}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-[var(--text)]">
                      {[entry.report.stage, entry.report.business_model]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </div>
                    {entry.report.market_analysis?.demand_supply_balance?.primary_constraint && (
                      <div className="mt-0.5 text-[12px] text-[var(--brand)]">
                        {entry.report.market_analysis.demand_supply_balance.primary_constraint}
                      </div>
                    )}
                  </td>
                  <td className="tabular px-4 py-3.5 font-medium text-[var(--text)]">
                    {sim.ltv_cac_ratio !== null ? `${sim.ltv_cac_ratio}x` : "—"}
                  </td>
                  <td className="tabular px-4 py-3.5 text-[var(--muted)]">
                    {sim.payback_months !== null ? `${sim.payback_months} mo` : "—"}
                  </td>
                  <td className="tabular px-4 py-3.5 text-[var(--muted)]">
                    {sim.breakeven_customers !== null
                      ? sim.breakeven_customers.toLocaleString()
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2.5">
                      <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--active)] sm:block">
                        <div
                          className="h-full origin-left rounded-full bg-[var(--brand)]"
                          style={{ transform: `scaleX(${pct})` }}
                        />
                      </div>
                      <span
                        className={`tabular rounded-md px-2 py-0.5 text-[12.5px] font-semibold ${statusPillClasses(
                          score
                        )}`}
                      >
                        {score !== null ? `${score}/10` : "—"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {history.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${shortTitle(entry.report)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(entry.id);
                        }}
                        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--pill-negative-bg)] hover:text-[var(--negative)]"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
