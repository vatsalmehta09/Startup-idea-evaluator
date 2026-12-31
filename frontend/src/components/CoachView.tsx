import { AlertTriangle, ArrowUpRight, MessageSquare, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { renderSafeMarkdown, statusPillClasses } from "@/lib/formatters";
import type { HistoryEntry } from "@/types";

interface CoachViewProps {
  entry: HistoryEntry;
  coachInput: string;
  setCoachInput: (v: string) => void;
  coachBusy: boolean;
  onSend: (overridePrompt?: string) => void;
  onPushToPitch: () => void;
}

export function CoachView({
  entry,
  coachInput,
  setCoachInput,
  coachBusy,
  onSend,
  onPushToPitch,
}: CoachViewProps) {
  const report = entry.report;
  const killer = report.advisor?.first_rejection_risk?.primary_killer;
  const constraint = report.market_analysis?.demand_supply_balance?.primary_constraint;
  const assumptions = report.market_analysis?.idea_understanding?.key_assumptions ?? [];

  const suggestions = [
    killer
      ? `How do we eliminate "${killer}" in 14 days for under $500?`
      : "What is our weakest assumption and how do we test it cheaply?",
    constraint
      ? `Since this is ${constraint}, how should we sequence launch supply vs. demand?`
      : "Should we launch supply-first or demand-first, and in what geography?",
    "What happens to LTV:CAC and payback if we raise pricing or move upmarket?",
    "Suggest 3 sharper product names and a one-sentence positioning statement.",
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-stretch">
      {/* Compact Context Rail — matches right conversation sheet height */}
      <aside className="vl-sheet flex min-w-0 flex-col space-y-4 p-5">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--text)]">Dossier context</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
            Every reply is grounded in this evaluation.
          </p>
        </div>

        <dl className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)] text-[13px]">
          {report.viability_score !== null && (
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[var(--muted)]">Viability</dt>
              <dd>
                <span
                  className={`tabular rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${statusPillClasses(
                    report.viability_score
                  )}`}
                >
                  {report.viability_score}/10
                </span>
              </dd>
            </div>
          )}
          {constraint && (
            <div className="py-2.5">
              <dt className="text-[12px] text-[var(--muted)]">Binding constraint</dt>
              <dd className="mt-0.5 font-medium text-[var(--text)]">{constraint}</dd>
            </div>
          )}
          {killer && (
            <div className="py-2.5">
              <dt className="inline-flex items-center gap-1 text-[12px] text-[var(--negative)]">
                <AlertTriangle className="size-3" />
                Top risk
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--text)]">{killer}</dd>
            </div>
          )}
        </dl>

        {assumptions.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--muted)]">Key assumptions</div>
            <ul className="space-y-1.5 text-[12.5px] leading-snug text-[var(--muted)]">
              {assumptions.slice(0, 3).map((a, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--warning)]" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onPushToPitch}
          className="vl-press mt-auto inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--text)] hover:border-[var(--control)]"
        >
          Edit pivot in Pitch Lab
          <ArrowUpRight className="size-3.5 text-[var(--brand)]" />
        </button>
      </aside>

      {/* Main Conversation Sheet — starter 2x2 grid sits neatly inside empty state */}
      <section className="vl-sheet flex min-h-[440px] min-w-0 flex-col p-5 sm:p-6">
        <div className="vl-scroll mb-4 flex-1 space-y-4 overflow-y-auto pr-1">
          {entry.chat.length === 0 && !coachBusy ? (
            <div className="flex h-full flex-col justify-center gap-6 py-4">
              <div className="space-y-1.5 text-center">
                <MessageSquare className="mx-auto size-5 text-[var(--brand)]" />
                <h3 className="text-[17px] font-semibold text-[var(--text)]">
                  Interrogate the analyst’s thesis
                </h3>
                <p className="mx-auto max-w-md text-[13.5px] leading-relaxed text-[var(--muted)]">
                  Start with a focused stress-test below or ask your own pricing, buyer, or supply question.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={coachBusy}
                    onClick={() => onSend(prompt)}
                    className="vl-press vl-plane flex min-h-[78px] cursor-pointer items-start p-3.5 text-start text-[13px] leading-snug text-[var(--text)] transition-colors hover:bg-[var(--brand-soft)] hover:text-[var(--brand-ink)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {entry.chat.map((turn, idx) => (
                <article
                  key={idx}
                  className={
                    turn.role === "user"
                      ? "ml-auto max-w-[85%] rounded-[10px] bg-[var(--primary)] px-4 py-3 text-[14px] text-[var(--primary-ink)]"
                      : "vl-plane max-w-[92%] px-4 py-3.5 text-[14px] text-[var(--text)]"
                  }
                >
                  <div
                    className={`mb-1 text-[11.5px] font-semibold ${
                      turn.role === "user" ? "text-[var(--primary-ink)]/75" : "text-[var(--muted)]"
                    }`}
                  >
                    {turn.role === "user" ? "You" : "VentureLens coach"}
                  </div>
                  {turn.role === "user" ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{turn.content}</p>
                  ) : (
                    <div className="max-w-[68ch]">{renderSafeMarkdown(turn.content)}</div>
                  )}
                </article>
              ))}

              {coachBusy && (
                <div
                  role="status"
                  aria-label="Coach is drafting a response"
                  className="vl-plane max-w-[78%] space-y-2 px-4 py-3.5"
                >
                  <div className="text-[11.5px] font-semibold text-[var(--muted)]">
                    VentureLens coach is thinking…
                  </div>
                  <div className="h-3 w-4/5 animate-pulse rounded bg-[var(--active)]" />
                  <div className="h-3 w-3/5 animate-pulse rounded bg-[var(--active)]" />
                </div>
              )}
            </>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSend();
          }}
          className="vl-hairline-t flex gap-2 pt-4"
        >
          <label htmlFor="coach-input" className="sr-only">
            Ask a follow-up question
          </label>
          <Input
            id="coach-input"
            className="h-10 border-[var(--control)] bg-[var(--surface)] text-base sm:text-[14px]"
            placeholder="Ask about pricing tiers, buyer CAC, or supply bottlenecks…"
            value={coachInput}
            onChange={(e) => setCoachInput(e.target.value)}
          />
          <button
            type="submit"
            disabled={coachBusy || !coachInput.trim()}
            className="vl-press inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--primary)] px-4 text-[13.5px] font-semibold text-[var(--primary-ink)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="size-3.5" />
            {coachBusy ? "Sending…" : "Ask"}
          </button>
        </form>
      </section>
    </div>
  );
}
