import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, FileText } from "lucide-react";
import { ApiKeysDrawer } from "@/components/ApiKeysDrawer";
import { CoachView } from "@/components/CoachView";
import { CompareView } from "@/components/CompareView";
import { HeaderBar, type ThemeMode, type TopScreen } from "@/components/HeaderBar";
import { MarketView } from "@/components/MarketView";
import { MemoPreviewModal } from "@/components/MemoPreviewModal";
import {
  PitchLabView,
  type LiveProgressState,
} from "@/components/PitchLabView";
import { SimulatorPanel } from "@/components/SimulatorPanel";
import { VerdictView } from "@/components/VerdictView";
import { downloadFile, shortTitle } from "@/lib/formatters";
import { buildMarkdownReport, buildPrintableHtml } from "@/lib/memoExport";
import { NOT_SURE, type PitchPreset } from "@/lib/pitchConfig";
import { SAMPLE_ENTRY } from "@/sampleReport";
import {
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  type EvaluationReport,
  type HistoryEntry,
} from "@/types";

type ReportTab = "verdict" | "market" | "economics" | "coach";
type ExperimentStatus = "pending" | "passed" | "failed";

const THEME_STORAGE_KEY = "venturelens_theme";
const HISTORY_STORAGE_KEY = "venturelens_history_v1";

type ApiBody = { detail?: string; answer?: string; [key: string]: unknown };

async function readJson(res: Response): Promise<ApiBody> {
  const data: unknown = await res.json().catch(() => null);
  if (data && typeof data === "object") return data as ApiBody;
  return {
    detail: res.ok
      ? "Empty response from API."
      : `API unreachable (${res.status}). Start FastAPI on port 8000.`,
  };
}

const NEXT_STATUS: Record<ExperimentStatus, ExperimentStatus> = {
  pending: "passed",
  passed: "failed",
  failed: "pending",
};

function loadInitialHistory(): HistoryEntry[] {
  try {
    const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as HistoryEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((h) => (h.isSample ? SAMPLE_ENTRY : h));
      }
    }
  } catch {
    // Fallback cleanly to sample entry
  }
  return [SAMPLE_ENTRY];
}

export default function App() {
  const [history, setHistory] = useState<HistoryEntry[]>(loadInitialHistory);
  const [activeId, setActiveId] = useState<string>(
    () => history[history.length - 1]?.id ?? SAMPLE_ENTRY.id
  );
  const [screen, setScreen] = useState<TopScreen>(() =>
    history.some((h) => !h.isSample) ? "report" : "pitch"
  );
  const [reportTab, setReportTab] = useState<ReportTab>("verdict");

  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light"
  );
  const [undoHistory, setUndoHistory] = useState<HistoryEntry[] | null>(null);
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [showSavedMenu, setShowSavedMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [memoPreviewOpen, setMemoPreviewOpen] = useState(false);

  const [geminiKey, setGeminiKey] = useState("");
  const [serpapiKey, setSerpapiKey] = useState("");

  const [idea, setIdea] = useState("");
  const [stage, setStage] = useState<string>("Idea");
  const [businessModel, setBusinessModel] = useState<string>(NOT_SURE);
  const [targetMarket, setTargetMarket] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [extraInfo, setExtraInfo] = useState("");
  const [depth, setDepth] = useState<"quick" | "deep">("quick");
  const [bypassCache, setBypassCache] = useState(false);

  const [loading, setLoading] = useState(false);
  const [liveProgress, setLiveProgress] = useState<LiveProgressState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coachInput, setCoachInput] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    void root.offsetHeight;
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => root.classList.remove("theme-switching"));
    });
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota
    }
  }, [theme]);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => setApiReady(r.ok))
      .catch(() => setApiReady(false));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(-10)));
    } catch {
      // Ignore storage quota
    }
  }, [history]);

  useEffect(() => {
    if (!undoHistory) return;
    const timer = window.setTimeout(() => setUndoHistory(null), 10000);
    return () => window.clearTimeout(timer);
  }, [undoHistory]);

  const activeEntry =
    history.find((h) => h.id === activeId) ?? history[history.length - 1] ?? SAMPLE_ENTRY;
  const report = activeEntry.report;

  const overviewSim = useMemo(() => {
    const seed = extractUnitEconomicsSeed(report);
    return computeUnitEconomics(seed, 24);
  }, [report]);

  const memoHtml = useMemo(() => buildPrintableHtml(report), [report]);
  const memoMarkdown = useMemo(() => buildMarkdownReport(report), [report]);

  const goScreen = (nextScreen: TopScreen, nextTab?: ReportTab) => {
    setScreen(nextScreen);
    if (nextTab) setReportTab(nextTab);
    setShowSavedMenu(false);
    setShowExportMenu(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const applyPreset = (preset: PitchPreset) => {
    setIdea(preset.idea);
    setStage(preset.stage);
    setBusinessModel(preset.businessModel);
    setTargetMarket(preset.targetMarket);
    setCompetitors(preset.competitors);
    setExtraInfo(preset.extraInfo);
    setError(null);
  };

  const openPitchWithCurrent = () => {
    setIdea(report.idea);
    setStage(report.stage || "Idea");
    setBusinessModel(report.business_model || NOT_SURE);
    setTargetMarket(report.target_market || "");
    setCompetitors(report.competitors || "");
    setExtraInfo(report.extra_info || "");
    goScreen("pitch");
  };

  const openSampleReport = () => {
    setHistory((prev) => (prev.some((h) => h.isSample) ? prev : [SAMPLE_ENTRY, ...prev]));
    setActiveId(SAMPLE_ENTRY.id);
    goScreen("report", "verdict");
  };

  const saveCompletedReport = (evaluated: EvaluationReport) => {
    const entry: HistoryEntry = {
      id: `${Date.now()}`,
      isSample: false,
      report: evaluated,
      chat: [],
    };
    setHistory((prev) => [...prev.filter((item) => !item.isSample), entry]);
    setActiveId(entry.id);
    goScreen("report", "verdict");
  };

  const handleEvaluate = async () => {
    if (!idea.trim()) {
      setError("Describe your startup idea in 1–2 sentences before running an evaluation.");
      return;
    }
    setLoading(true);
    setError(null);
    setLiveProgress({ step: "search", message: "Starting VentureLens pipeline...", elapsedMs: 0 });

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (geminiKey.trim()) headers["X-Gemini-Key"] = geminiKey.trim();
    if (serpapiKey.trim()) headers["X-Serpapi-Key"] = serpapiKey.trim();

    const bodyPayload = JSON.stringify({
      idea,
      stage,
      business_model: businessModel === NOT_SURE ? "" : businessModel,
      target_market: targetMarket,
      competitors,
      extra_info: extraInfo,
      depth,
      bypass_cache: bypassCache,
    });

    try {
      const streamRes = await fetch("/api/evaluate/stream", {
        method: "POST",
        headers,
        body: bodyPayload,
      });

      const contentType = streamRes.headers.get("content-type") || "";
      if (streamRes.ok && contentType.includes("text/event-stream") && streamRes.body) {
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalReport: EvaluationReport | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson) continue;
            const evt = JSON.parse(rawJson) as {
              type?: string;
              step?: string;
              message?: string;
              elapsed_ms?: number;
              detail?: string;
              report?: EvaluationReport;
            };
            if (evt.type === "progress") {
              setLiveProgress({
                step: evt.step || "analysis",
                message: evt.message || "Analyzing...",
                elapsedMs: evt.elapsed_ms ?? 0,
              });
            } else if (evt.type === "error") {
              throw new Error(evt.detail || "Evaluation failed");
            } else if (evt.type === "complete" && evt.report) {
              finalReport = evt.report;
            }
          }
        }
        if (!finalReport) throw new Error("Stream ended before returning an evaluation report.");
        saveCompletedReport(finalReport);
        return;
      }

      if (streamRes.status === 404 || !streamRes.body) {
        const res = await fetch("/api/evaluate", { method: "POST", headers, body: bodyPayload });
        const data = await readJson(res);
        if (!res.ok) throw new Error(data.detail || "Evaluation failed");
        saveCompletedReport(data as unknown as EvaluationReport);
        return;
      }

      const errData = await readJson(streamRes);
      throw new Error(errData.detail || "Evaluation failed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach API server.");
    } finally {
      setLoading(false);
      setLiveProgress(null);
    }
  };

  const handleFollowUp = async (overridePrompt?: string) => {
    const raw = overridePrompt ?? coachInput;
    if (!raw.trim() || coachBusy) return;
    const question = raw.trim();
    if (!overridePrompt) setCoachInput("");
    setCoachBusy(true);
    const updatedChat = [...activeEntry.chat, { role: "user" as const, content: question }];
    setHistory((prev) =>
      prev.map((h) => (h.id === activeEntry.id ? { ...h, chat: updatedChat } : h))
    );

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (geminiKey.trim()) headers["X-Gemini-Key"] = geminiKey.trim();
      const res = await fetch("/api/followup", {
        method: "POST",
        headers,
        body: JSON.stringify({
          report: activeEntry.report,
          question,
          history: activeEntry.chat,
        }),
      });
      const data = await readJson(res);
      const reply = res.ok
        ? data.answer || "No answer returned."
        : `Error: ${data.detail || "Request failed"}`;
      setHistory((prev) =>
        prev.map((h) =>
          h.id === activeEntry.id
            ? { ...h, chat: [...updatedChat, { role: "assistant" as const, content: reply }] }
            : h
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to contact API.";
      setHistory((prev) =>
        prev.map((h) =>
          h.id === activeEntry.id
            ? {
                ...h,
                chat: [...updatedChat, { role: "assistant" as const, content: `Error: ${msg}` }],
              }
            : h
        )
      );
    } finally {
      setCoachBusy(false);
    }
  };

  const cycleExperimentStatus = (idx: number) => {
    setHistory((prev) =>
      prev.map((h) => {
        if (h.id !== activeEntry.id) return h;
        const curr = h.experimentStatuses?.[idx] ?? "pending";
        return {
          ...h,
          experimentStatuses: {
            ...(h.experimentStatuses ?? {}),
            [idx]: NEXT_STATUS[curr],
          },
        };
      })
    );
  };

  const deleteHistoryEntry = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) {
        setActiveId(SAMPLE_ENTRY.id);
        goScreen("pitch");
        return [SAMPLE_ENTRY];
      }
      if (activeId === id) {
        setActiveId(next[next.length - 1].id);
      }
      return next;
    });
  };

  const resetHistory = () => {
    setUndoHistory(history);
    setHistory([SAMPLE_ENTRY]);
    setActiveId(SAMPLE_ENTRY.id);
    goScreen("pitch");
  };

  const undoReset = () => {
    if (!undoHistory) return;
    setHistory(undoHistory);
    setActiveId(undoHistory[undoHistory.length - 1]?.id ?? SAMPLE_ENTRY.id);
    setUndoHistory(null);
  };

  const ideaAnatomy = report.market_analysis?.idea_understanding;
  const demandSupplyBalance = report.market_analysis?.demand_supply_balance;
  const failedSections = [
    report.market_analysis?.error && "Market",
    report.financial_analysis?.error && "Financial",
    report.advisor?.error && "Advisor",
  ].filter(Boolean) as string[];

  const evalMeta = report.evaluation_meta;

  const reportTabs: { id: ReportTab; label: string }[] = [
    { id: "verdict", label: "Verdict" },
    { id: "market", label: "Market" },
    { id: "economics", label: "Economics" },
    {
      id: "coach",
      label: activeEntry.chat.length ? `Coach (${activeEntry.chat.length})` : "Coach",
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] bg-[var(--ground)] text-[var(--text)]">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>

        <HeaderBar
          screen={screen}
          history={history}
          activeId={activeEntry.id}
          theme={theme}
          apiReady={apiReady}
          showSavedMenu={showSavedMenu}
          setShowSavedMenu={setShowSavedMenu}
          showExportMenu={showExportMenu}
          setShowExportMenu={setShowExportMenu}
          showKeys={showKeys}
          setShowKeys={setShowKeys}
          onGoScreen={(s) => goScreen(s, s === "report" ? reportTab : undefined)}
          onSelectEntry={(id) => {
            setActiveId(id);
            goScreen("report", "verdict");
          }}
          onDeleteEntry={deleteHistoryEntry}
          onResetHistory={resetHistory}
          onToggleTheme={toggleTheme}
          onOpenMemoPreview={() => setMemoPreviewOpen(true)}
          onDownloadHtml={() => downloadFile("venture_evaluation.html", memoHtml, "text/html")}
          onDownloadMarkdown={() =>
            downloadFile("venture_evaluation.md", memoMarkdown, "text/markdown")
          }
          onDownloadJson={() =>
            downloadFile(
              "venture_evaluation.json",
              JSON.stringify(report, null, 2),
              "application/json"
            )
          }
        />

        <main id="main-content" className="mx-auto w-full max-w-[1160px] px-4 py-7 sm:px-6 sm:py-9">
          <ApiKeysDrawer
            open={showKeys}
            geminiKey={geminiKey}
            setGeminiKey={setGeminiKey}
            serpapiKey={serpapiKey}
            setSerpapiKey={setSerpapiKey}
            apiReady={apiReady}
            onClose={() => setShowKeys(false)}
          />

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${screen}-${screen === "report" ? `${activeEntry.id}-${reportTab}` : ""}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
            >
              {screen === "pitch" && (
                <PitchLabView
                  idea={idea}
                  setIdea={setIdea}
                  stage={stage}
                  setStage={setStage}
                  businessModel={businessModel}
                  setBusinessModel={setBusinessModel}
                  targetMarket={targetMarket}
                  setTargetMarket={setTargetMarket}
                  competitors={competitors}
                  setCompetitors={setCompetitors}
                  extraInfo={extraInfo}
                  setExtraInfo={setExtraInfo}
                  depth={depth}
                  setDepth={setDepth}
                  bypassCache={bypassCache}
                  setBypassCache={setBypassCache}
                  loading={loading}
                  liveProgress={liveProgress}
                  error={error}
                  apiReady={apiReady}
                  onApplyPreset={applyPreset}
                  onOpenSample={openSampleReport}
                  onSubmit={handleEvaluate}
                />
              )}

              {screen === "report" && (
                <div className="space-y-7">
                  {failedSections.length > 0 && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--negative)]/30 bg-[var(--pill-negative-bg)] px-4 py-3 text-[13px] text-[var(--pill-negative-ink)]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="size-4 shrink-0" />
                        {failedSections.join(", ")} analysis returned incomplete data. Some sections fell back to defaults.
                      </span>
                      <button
                        type="button"
                        onClick={openPitchWithCurrent}
                        className="cursor-pointer font-semibold underline underline-offset-2"
                      >
                        Re-run evaluation
                      </button>
                    </div>
                  )}

                  {/* Flat Dossier Masthead + Underline Tabs */}
                  <div className="border-b border-[var(--border)]">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          {activeEntry.isSample && (
                            <span className="rounded-md bg-[var(--pill-warning-bg)] px-2 py-0.5 font-semibold text-[var(--pill-warning-ink)]">
                              Sample dossier
                            </span>
                          )}
                          <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 font-medium text-[var(--text)]">
                            {report.stage || "Venture"}
                          </span>
                          <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-medium text-[var(--brand-ink)]">
                            {report.business_model || "Model flexible"}
                          </span>
                          {demandSupplyBalance?.primary_constraint && (
                            <span className="rounded-md bg-[var(--pill-neutral-bg)] px-2 py-0.5 font-medium text-[var(--pill-neutral-ink)]">
                              {demandSupplyBalance.primary_constraint}
                            </span>
                          )}
                          {evalMeta && (
                            <span className="text-[var(--faint)]">
                              {evalMeta.depth === "quick" ? "Quick triage" : "Deep dive"}
                              {evalMeta.cached_signals ? ", cached search" : ""}
                              {typeof evalMeta.total_tokens === "number" && evalMeta.total_tokens > 0
                                ? `, ${(evalMeta.total_tokens / 1000).toFixed(1)}k tokens`
                                : ""}
                            </span>
                          )}
                        </div>

                        <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-[32px]">
                          {shortTitle(report)}
                        </h1>
                        <p className="max-w-[70ch] text-[14.5px] leading-relaxed text-[var(--muted)]">
                          {ideaAnatomy?.plain_english_explanation || report.idea}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={openPitchWithCurrent}
                          className="vl-press inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--text)] hover:border-[var(--control)]"
                        >
                          Edit pitch
                        </button>
                        <button
                          type="button"
                          onClick={() => setMemoPreviewOpen(true)}
                          className="vl-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--primary)] px-3.5 text-[13px] font-medium text-[var(--primary-ink)] hover:opacity-90"
                        >
                          <FileText className="size-3.5" />
                          IC memo
                        </button>
                      </div>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Report sections"
                      className="mt-6 flex gap-6 overflow-x-auto"
                    >
                      {reportTabs.map((t) => {
                        const active = reportTab === t.id;
                        return (
                          <button
                            key={t.id}
                            role="tab"
                            aria-selected={active}
                            type="button"
                            onClick={() => {
                              setReportTab(t.id);
                              window.scrollTo({ top: 0, behavior: "instant" });
                            }}
                            className={`relative shrink-0 cursor-pointer pb-3 text-[13.5px] font-medium transition-colors ${
                              active
                                ? "text-[var(--text)]"
                                : "text-[var(--muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            <span>{t.label}</span>
                            {active && (
                              <motion.span
                                layoutId="report-tab-underline"
                                transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
                                className="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--brand)]"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {reportTab === "verdict" && (
                    <VerdictView
                      entry={activeEntry}
                      overviewSim={overviewSim}
                      onCycleExperimentStatus={cycleExperimentStatus}
                      onOpenEconomics={() => goScreen("report", "economics")}
                      onOpenCoach={() => goScreen("report", "coach")}
                    />
                  )}

                  {reportTab === "market" && <MarketView report={report} />}

                  {reportTab === "economics" && (
                    <SimulatorPanel key={activeEntry.id} report={report} />
                  )}

                  {reportTab === "coach" && (
                    <CoachView
                      entry={activeEntry}
                      coachInput={coachInput}
                      setCoachInput={setCoachInput}
                      coachBusy={coachBusy}
                      onSend={handleFollowUp}
                      onPushToPitch={openPitchWithCurrent}
                    />
                  )}
                </div>
              )}

              {screen === "compare" && (
                <div className="space-y-5">
                  <button
                    type="button"
                    onClick={() => goScreen("report", "verdict")}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[var(--brand)] hover:underline"
                  >
                    <ArrowLeft className="size-3.5" />
                    Back to current dossier
                  </button>
                  <CompareView
                    history={history}
                    activeId={activeEntry.id}
                    onSelect={(id) => {
                      setActiveId(id);
                      goScreen("report", "verdict");
                    }}
                    onDelete={deleteHistoryEntry}
                  />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Undo Toast lives outside main content and any inert container */}
        {undoHistory && (
          <div
            role="status"
            aria-live="polite"
            className="vl-popover fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-[10px] px-4 py-3 text-[13px]"
          >
            <span className="text-[var(--text)]">
              Cleared {undoHistory.filter((h) => !h.isSample).length} saved venture(s).
            </span>
            <button
              type="button"
              onClick={undoReset}
              className="cursor-pointer font-semibold text-[var(--brand)] hover:underline"
            >
              Undo
            </button>
          </div>
        )}

        <MemoPreviewModal
          open={memoPreviewOpen}
          htmlDoc={memoHtml}
          onClose={() => setMemoPreviewOpen(false)}
          onDownloadHtml={() => downloadFile("venture_evaluation.html", memoHtml, "text/html")}
          onDownloadMarkdown={() =>
            downloadFile("venture_evaluation.md", memoMarkdown, "text/markdown")
          }
        />
      </div>
    </MotionConfig>
  );
}
