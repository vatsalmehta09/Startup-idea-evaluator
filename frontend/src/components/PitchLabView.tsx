import { useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Zap,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  MODELS,
  NOT_SURE,
  PRESETS,
  STAGES,
  type PitchPreset,
} from "@/lib/pitchConfig";

export interface LiveProgressState {
  step: "search" | "analysis" | "advisor" | "done" | string;
  message: string;
  elapsedMs: number;
}

interface PitchLabViewProps {
  idea: string;
  setIdea: (v: string) => void;
  stage: string;
  setStage: (v: string) => void;
  businessModel: string;
  setBusinessModel: (v: string) => void;
  targetMarket: string;
  setTargetMarket: (v: string) => void;
  competitors: string;
  setCompetitors: (v: string) => void;
  extraInfo: string;
  setExtraInfo: (v: string) => void;
  depth: "quick" | "deep";
  setDepth: (v: "quick" | "deep") => void;
  bypassCache: boolean;
  setBypassCache: (v: boolean) => void;
  loading: boolean;
  liveProgress: LiveProgressState | null;
  error: string | null;
  apiReady: boolean | null;
  onApplyPreset: (preset: PitchPreset) => void;
  onOpenSample: () => void;
  onSubmit: () => void;
}

const STREAM_STEPS = [
  { id: "search", label: "Market and competitor signals" },
  { id: "analysis", label: "Demand, supply, and unit economics" },
  { id: "advisor", label: "Rejection risk and next tests" },
];

const CHECKS = [
  "Idea anatomy and explicit analyst assumptions",
  "Two-sided demand pull vs. supply bottleneck",
  "Bottom-up TAM, SAM, SOM with visible formula",
  "24-month cash runway and LTV:CAC simulator",
  "First rejection risk and 3 cheap validation tests",
];

export function PitchLabView({
  idea,
  setIdea,
  stage,
  setStage,
  businessModel,
  setBusinessModel,
  targetMarket,
  setTargetMarket,
  competitors,
  setCompetitors,
  extraInfo,
  setExtraInfo,
  depth,
  setDepth,
  bypassCache,
  setBypassCache,
  loading,
  liveProgress,
  error,
  apiReady,
  onApplyPreset,
  onOpenSample,
  onSubmit,
}: PitchLabViewProps) {
  const hasOptionalData = Boolean(
    targetMarket.trim() || competitors.trim() || extraInfo.trim() || businessModel !== NOT_SURE
  );
  const [showOptions, setShowOptions] = useState(hasOptionalData);

  const activeIdx = Math.max(
    0,
    STREAM_STEPS.findIndex((s) => s.id === liveProgress?.step)
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !loading) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
      {/* Left: Primary Workbench */}
      <div className="min-w-0 space-y-6">
        <div className="space-y-2.5">
          <h1 className="max-w-[20ch] text-[30px] leading-[1.12] font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-[38px]">
            Evaluate a startup pitch before you build
          </h1>
          <p className="max-w-[60ch] text-[15px] leading-relaxed text-[var(--muted)]">
            Describe the business in plain English. VentureLens produces a structured diligence
            memo covering market sizing, demand and supply bottlenecks, unit economics, and what
            breaks first.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="vl-sheet space-y-6 p-5 sm:p-7"
        >
          {/* Idea Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pitch-idea" className="text-[13.5px] font-semibold text-[var(--text)]">
                Startup pitch
              </label>
              {idea.trim() && !loading && (
                <button
                  type="button"
                  onClick={() => setIdea("")}
                  className="cursor-pointer text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Clear
                </button>
              )}
            </div>
            <Textarea
              id="pitch-idea"
              rows={5}
              className="min-h-[124px] resize-y border-[var(--control)] bg-[var(--surface)] text-base leading-relaxed text-[var(--text)] placeholder:text-[var(--faint)] sm:text-[14.5px]"
              placeholder="Example: Same-day freelance photographer booking marketplace for urban events, charging a 22% fee per booking…"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>

          {/* Depth Switch */}
          <fieldset className="space-y-2.5">
            <legend className="text-[13.5px] font-semibold text-[var(--text)]">
              Evaluation depth
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={depth === "quick"}
                onClick={() => setDepth("quick")}
                className={`vl-press cursor-pointer rounded-[10px] border p-3.5 text-left ${
                  depth === "quick"
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--control)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--text)]">
                    <Zap className="size-3.5 text-[var(--brand)]" />
                    Quick triage
                  </span>
                  <span className="rounded bg-[var(--pill-positive-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--pill-positive-ink)]">
                    1 AI call
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-[var(--muted)]">
                  Fastest pass for rough pitches with zero search fees.
                </p>
              </button>

              <button
                type="button"
                aria-pressed={depth === "deep"}
                onClick={() => setDepth("deep")}
                className={`vl-press cursor-pointer rounded-[10px] border p-3.5 text-left ${
                  depth === "deep"
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--control)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[var(--text)]">
                    Full deep dive
                  </span>
                  <span className="rounded bg-[var(--pill-neutral-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--pill-neutral-ink)]">
                    Web + 3 analysts
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-[var(--muted)]">
                  Live competitor pricing and cached search grounding.
                </p>
              </button>
            </div>
          </fieldset>

          {/* Progressive Disclosure Context Fields */}
          <div className="vl-hairline-t pt-4">
            <button
              type="button"
              onClick={() => setShowOptions((v) => !v)}
              aria-expanded={showOptions}
              className="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-left text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
            >
              <span>Optional context (stage, business model, buyers, competitors)</span>
              {showOptions ? (
                <ChevronUp className="size-4 shrink-0" />
              ) : (
                <ChevronDown className="size-4 shrink-0" />
              )}
            </button>

            {showOptions && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pitch-stage"
                      className="text-[12.5px] font-medium text-[var(--text)]"
                    >
                      Stage
                    </label>
                    <Select value={stage} onValueChange={(v) => v && setStage(v)}>
                      <SelectTrigger
                        id="pitch-stage"
                        className="h-9 w-full border-[var(--control)] bg-[var(--surface)]"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STAGES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pitch-model"
                      className="text-[12.5px] font-medium text-[var(--text)]"
                    >
                      Business model
                    </label>
                    <Select value={businessModel} onValueChange={(v) => v && setBusinessModel(v)}>
                      <SelectTrigger
                        id="pitch-model"
                        className="h-9 w-full border-[var(--control)] bg-[var(--surface)]"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MODELS.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pitch-market"
                      className="text-[12.5px] font-medium text-[var(--text)]"
                    >
                      Target buyer
                    </label>
                    <Input
                      id="pitch-market"
                      className="h-9 border-[var(--control)] bg-[var(--surface)]"
                      placeholder="e.g. US SMB accounting firms"
                      value={targetMarket}
                      onChange={(e) => setTargetMarket(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pitch-comp"
                      className="text-[12.5px] font-medium text-[var(--text)]"
                    >
                      Known competitors
                    </label>
                    <Input
                      id="pitch-comp"
                      className="h-9 border-[var(--control)] bg-[var(--surface)]"
                      placeholder="Comma-separated alternatives"
                      value={competitors}
                      onChange={(e) => setCompetitors(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pitch-extra"
                    className="text-[12.5px] font-medium text-[var(--text)]"
                  >
                    Pricing, take-rate, or supply notes
                  </label>
                  <Input
                    id="pitch-extra"
                    className="h-9 border-[var(--control)] bg-[var(--surface)]"
                    placeholder="Optional pricing tiers or operational notes"
                    value={extraInfo}
                    onChange={(e) => setExtraInfo(e.target.value)}
                  />
                </div>

                {depth === "deep" && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--muted)]">
                    <input
                      type="checkbox"
                      checked={bypassCache}
                      onChange={(e) => setBypassCache(e.target.checked)}
                      className="size-4 accent-[var(--brand)]"
                    />
                    <RefreshCw className="size-3.5" />
                    Refresh 24h web signal cache (runs new SerpAPI search)
                  </label>
                )}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--negative)]/40 bg-[var(--pill-negative-bg)] px-3.5 py-2.5 text-[13px] text-[var(--pill-negative-ink)]"
            >
              {error}
            </div>
          )}

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="vl-plane space-y-3 border border-[var(--brand)]/40 bg-[var(--brand-soft)] p-4"
            >
              <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[var(--brand-ink)]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" />
                  {liveProgress?.message || "Starting analysis pipeline..."}
                </span>
                {liveProgress && (
                  <span className="mono tabular text-[12px]">
                    {(liveProgress.elapsedMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
              <ol className="space-y-1.5 text-[12.5px]">
                {STREAM_STEPS.map((st, idx) => {
                  const done = liveProgress?.step === "done" || idx < activeIdx;
                  const active = idx === activeIdx && liveProgress?.step !== "done";
                  return (
                    <li
                      key={st.id}
                      className={`flex items-center gap-2 ${
                        done || active ? "font-medium text-[var(--text)]" : "text-[var(--muted)]"
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-[var(--positive)]" />
                      ) : active ? (
                        <Loader2 className="size-3.5 shrink-0 animate-spin text-[var(--brand)]" />
                      ) : (
                        <span className="size-1.5 shrink-0 rounded-full bg-[var(--control)]" />
                      )}
                      <span>{st.label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  apiReady === true
                    ? "bg-[var(--positive)]"
                    : apiReady === false
                    ? "bg-[var(--negative)]"
                    : "bg-[var(--control)]"
                }`}
              />
              <span>
                {apiReady === true
                  ? "Backend connected (port 8000)"
                  : apiReady === false
                  ? "Backend offline — start port 8000 for live runs"
                  : "Checking backend connection..."}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="mono hidden text-[11px] text-[var(--faint)] sm:inline">
                Ctrl+Enter
              </span>
              <button
                type="submit"
                disabled={loading}
                className="vl-press inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] bg-[var(--primary)] px-5 text-[13.5px] font-semibold text-[var(--primary-ink)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "Evaluating..."
                  : depth === "quick"
                  ? "Run quick triage"
                  : "Run deep dive"}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Right: Diligence Blueprint Rail (open canvas, hairline divisions) */}
      <aside className="min-w-0 space-y-7 lg:pt-1">
        <div className="space-y-3">
          <h2 className="text-[13px] font-semibold text-[var(--text)]">What gets evaluated</h2>
          <ul className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)] text-[13px] text-[var(--muted)]">
            {CHECKS.map((item) => (
              <li key={item} className="py-2.5">
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--text)]">Start from a template</h2>
          <div className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:text-[var(--brand)]"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-[var(--text)] group-hover:text-[var(--brand)]">
                    {preset.label}
                  </div>
                  <div className="text-[12px] text-[var(--faint)]">{preset.tag}</div>
                </div>
                <ArrowRight className="size-3.5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand)]" />
              </button>
            ))}
          </div>
        </div>

        <div className="vl-plane space-y-2 p-4">
          <div className="text-[13px] font-semibold text-[var(--text)]">
            Inspect a completed dossier
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
            Explore the preloaded photo-marketplace evaluation with live unit economics and exportable IC memo.
          </p>
          <button
            type="button"
            onClick={onOpenSample}
            className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[var(--brand)] hover:underline"
          >
            Open sample report
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </aside>
    </div>
  );
}
