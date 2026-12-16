import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  GitCompare,
  KeyRound,
  LayoutGrid,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Send,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { RunwayChart } from "@/components/RunwayChart";
import CountUp from "@/components/reactbits/CountUp/CountUp";
import { SimulatorPanel } from "@/components/SimulatorPanel";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SAMPLE_ENTRY } from "@/sampleReport";
import {
  buildMarkdownReport,
  buildPrintableHtml,
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  normalizeScore,
  type EvaluationReport,
  type HistoryEntry,
} from "@/types";

type NavView = "overview" | "pitch" | "economics" | "market" | "coach" | "compare";
type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "venturelens_theme";

const STAGES = ["Idea", "MVP", "Early Revenue"] as const;
// Sent to the API as "" so the analyst infers the model instead of being biased by a default.
const NOT_SURE = "Not sure, let the analyst decide";
const MODELS = [
  NOT_SURE,
  "B2B SaaS",
  "Consumer App",
  "Marketplace",
  "AI Tool / API",
  "Services",
  "Commerce / D2C",
  "Hardware",
  "FinTech",
  "Healthcare",
  "Other",
] as const;
const HISTORY_STORAGE_KEY = "venturelens_history_v1";

const PRESETS = [
  {
    label: "Same-day photo marketplace",
    idea: "Same-day freelance photographer booking marketplace for sub-2-hour urban events",
    stage: "MVP",
    businessModel: "Marketplace",
    targetMarket: "US metro event hosts & boutique agencies",
    competitors: "Thumbtack, Fiverr, Snappr",
    extraInfo: "Sub-2-hour dispatch radius with flat hourly bundles",
  },
  {
    label: "B2B invoice auditor",
    idea: "AI freight and vendor invoice auditor that flags duplicate surcharges for mid-market distributors",
    stage: "Early Revenue",
    businessModel: "B2B SaaS",
    targetMarket: "US wholesale distributors doing $10M-$100M revenue",
    competitors: "Vic.ai, Stampli, Tipalti",
    extraInfo: "NetSuite + QuickBooks read-only sync, 15% savings share or $499/mo",
  },
  {
    label: "Clinic meal-plan copilot",
    idea: "Personalized nutrition and local grocery integration tool sold through outpatient dietitian clinics",
    stage: "Idea",
    businessModel: "B2B SaaS",
    targetMarket: "Independent outpatient dietitians and wellness clinics",
    competitors: "Healthie, Practice Better, Eat This Much",
    extraInfo: "HIPAA-ready allergy guardrails and local grocery availability matching",
  },
];

function statusPillClasses(score: number | null) {
  if (score === null) return "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]";
  if (score >= 7.5) return "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]";
  if (score >= 5.0) return "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]";
  return "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]";
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function shortTitle(report: EvaluationReport): string {
  if (report.title?.trim()) return report.title.trim();
  const words = report.idea.trim().split(/\s+/).filter(Boolean);
  let acc = "";
  for (const w of words.slice(0, 4)) {
    const next = acc ? `${acc} ${w}` : w;
    if (next.length > 26 && acc) break;
    acc = next;
  }
  return acc || "Venture dossier";
}

// Proxy returns HTML/empty body when FastAPI is down; avoid "Unexpected end of JSON input".
type ApiBody = { detail?: string; answer?: string; [key: string]: unknown };

async function readJson(res: Response): Promise<ApiBody> {
  const data: unknown = await res.json().catch(() => null);
  if (data && typeof data === "object") return data as ApiBody;
  return { detail: res.ok ? "Empty response from API." : `API unreachable (${res.status}). Start FastAPI on port 8000.` };
}

function DetailCell({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="space-y-1">
      <div className="text-[12px] font-medium text-[var(--muted)]">{label}</div>
      <p className="text-[13px] leading-relaxed text-[var(--text)]">{value}</p>
    </div>
  );
}

function VentureLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" stroke="var(--brand)" strokeWidth="1.8" />
      <path d="M7.5 15.5L11 8.5L14 13.5L16.5 10.5" stroke="var(--brand)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16.5" cy="10.5" r="1.5" fill="var(--brand)" />
    </svg>
  );
}

const FIELD_LABELS: Record<string, string> = {
  plain_english_explanation: "In plain English",
  buyer_vs_user: "Who buys vs. who uses",
  why_now: "Why now",
  willingness_to_pay_signal: "Willingness to pay",
  supplier_incentives_or_cogs: "Supplier incentives or cost of goods",
  capacity_and_bottlenecks: "Capacity and bottlenecks",
  cold_start_requirement: "Minimum supply needed to launch",
  leakage_or_dependency_risk: "Leakage or dependency risk",
  equilibrium_mechanism: "How to keep both sides balanced",
  unit_throughput_metric: "Metric that links supply to demand",
  verified_from_search: "Backed by search",
  estimated_by_model: "Model estimate",
};
const ACRONYMS = /\b(tam|sam|som|cac|ltv|cogs|gmv|mrr|arr|arpu|acv|api|uvp|ai|b2b|b2c|usd)\b/gi;

// Sentence case with real acronyms, instead of Title Casing raw JSON keys.
function fieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const words = key.replace(/_/g, " ").trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(ACRONYMS, (m) => m.toUpperCase());
}

function StructuredDetails({ data }: { data: unknown }) {
  if (data === null || data === undefined) return null;
  if (typeof data !== "object") {
    return <p className="text-[14px] leading-relaxed text-[var(--text)]">{String(data)}</p>;
  }
  if (Array.isArray(data)) {
    return (
      <ul className="space-y-2 text-[14px]">
        {data.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
            <div className="min-w-0 flex-1">
              {typeof item === "object" ? <StructuredDetails data={item} /> : String(item)}
            </div>
          </li>
        ))}
      </ul>
    );
  }
  const entries = Object.entries(data as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== null);
  return (
    <dl className="divide-y divide-[var(--rule)] text-[14px]">
      {entries.map(([k, v]) => (
        <div key={k} className="py-2.5 first:pt-0 last:pb-0">
          <dt className="text-[12px] font-medium text-[var(--muted)]">{fieldLabel(k)}</dt>
          <dd className="mt-1">
            {typeof v === "object" ? <StructuredDetails data={v} /> : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function App() {
  const [view, setView] = useState<NavView>("overview");
  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeNavRef = useRef<HTMLButtonElement>(null);
  const [undoHistory, setUndoHistory] = useState<HistoryEntry[] | null>(null);
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [serpapiKey, setSerpapiKey] = useState("");

  const [idea, setIdea] = useState("");
  const [stage, setStage] = useState<string>("Idea");
  const [businessModel, setBusinessModel] = useState<string>(NOT_SURE);
  const [targetMarket, setTargetMarket] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [extraInfo, setExtraInfo] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as HistoryEntry[];
        // Refresh a stored specimen so it picks up new sample fields.
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((h) => (h.isSample ? SAMPLE_ENTRY : h));
      }
    } catch {
      // Fallback to specimen
    }
    return [SAMPLE_ENTRY];
  });
  const [activeId, setActiveId] = useState<string>(history[history.length - 1]?.id ?? SAMPLE_ENTRY.id);
  const [overviewSeries, setOverviewSeries] = useState<"cash_balance" | "mrr">("cash_balance");

  const [coachInput, setCoachInput] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);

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

  const activeEntry = history.find((h) => h.id === activeId) ?? history[history.length - 1] ?? SAMPLE_ENTRY;
  const report = activeEntry.report;

  const overviewSim = useMemo(() => {
    const seed = extractUnitEconomicsSeed(report);
    return computeUnitEconomics(seed, 24);
  }, [report]);

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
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
    setView("pitch");
  };

  const handleEvaluate = async () => {
    if (!idea.trim()) {
      setError("Enter a startup idea description before evaluating.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (geminiKey.trim()) headers["X-Gemini-Key"] = geminiKey.trim();
      if (serpapiKey.trim()) headers["X-Serpapi-Key"] = serpapiKey.trim();

      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          idea,
          stage,
          business_model: businessModel === NOT_SURE ? "" : businessModel,
          target_market: targetMarket,
          competitors,
          extra_info: extraInfo,
        }),
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.detail || "Evaluation failed");

      const entry: HistoryEntry = {
        id: `${Date.now()}`,
        isSample: false,
        report: data as unknown as EvaluationReport,
        chat: [],
      };
      setHistory((prev) => {
        const realOnly = prev.filter((item) => !item.isSample);
        return [...realOnly, entry];
      });
      setActiveId(entry.id);
      setView("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach API server.");
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUp = async () => {
    if (!coachInput.trim() || coachBusy) return;
    const question = coachInput.trim();
    setCoachInput("");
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
      const reply = res.ok ? data.answer || "No answer returned." : `Error: ${data.detail || "Request failed"}`;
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
            ? { ...h, chat: [...updatedChat, { role: "assistant" as const, content: `Error: ${msg}` }] }
            : h
        )
      );
    } finally {
      setCoachBusy(false);
    }
  };

  const breakdown = report.advisor?.viability_assessment?.scoring_breakdown ?? {};
  const breakdownItems = Object.entries(breakdown)
    .map(([dim, raw]) => ({ dim: dim.replace(/_/g, " "), val: normalizeScore(raw) }))
    .filter((item): item is { dim: string; val: number } => item.val !== null);

  const experiments = report.advisor?.validation_experiments ?? [];
  const killer = report.advisor?.first_rejection_risk;
  const ideaAnatomy = report.market_analysis?.idea_understanding;
  const demandDynamics = report.market_analysis?.demand_dynamics;
  const supplyDynamics = report.market_analysis?.supply_dynamics;
  const demandSupplyBalance = report.market_analysis?.demand_supply_balance;
  const rawMarketSize = report.market_analysis?.market_summary?.market_size;
  const marketSize = rawMarketSize && typeof rawMarketSize === "object" ? rawMarketSize : null;
  const evidenceNotes = report.market_analysis?.evidence_notes;
  const failedSections = [
    report.market_analysis?.error && "Market",
    report.financial_analysis?.error && "Financial",
    report.advisor?.error && "Advisor",
  ].filter(Boolean) as string[];
  const marketRemainder = useMemo(() => {
    const {
      idea_understanding: _iu,
      demand_dynamics: _dd,
      supply_dynamics: _sd,
      demand_supply_balance: _dsb,
      evidence_notes: _ev,
      ...rest
    } = report.market_analysis ?? {};
    // Structured market_size gets its own TAM/SAM/SOM strip; keep legacy string sizes inline.
    const summary = rest.market_summary;
    if (summary && typeof summary.market_size === "object") {
      const { market_size: _ms, ...summaryRest } = summary;
      return { ...rest, market_summary: summaryRest };
    }
    return rest;
  }, [report.market_analysis]);
  const latestSimPoint = overviewSim.series[overviewSim.series.length - 1];

  const navItems: { id: NavView; label: string; icon: typeof LayoutGrid; count?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "pitch", label: "Pitch lab", icon: Compass },
    { id: "economics", label: "Unit economics", icon: SlidersHorizontal },
    { id: "market", label: "Market & sources", icon: BarChart3, count: report.sources?.length || undefined },
    { id: "coach", label: "Pivot coach", icon: MessageSquare, count: activeEntry.chat.length || undefined },
    ...(history.length >= 2 ? [{ id: "compare" as const, label: "Compare runs", icon: GitCompare, count: history.length }] : []),
  ];

  const selectNav = (id: NavView) => {
    setView(id);
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    closeNavRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileMenuOpen(false);
    const desktop = window.matchMedia("(min-width: 768px)");
    const onWide = () => desktop.matches && setMobileMenuOpen(false);
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onWide);
      opener?.focus();
    };
  }, [mobileMenuOpen]);

  const resetHistory = () => {
    setUndoHistory(history);
    setHistory([SAMPLE_ENTRY]);
    setActiveId(SAMPLE_ENTRY.id);
  };

  const undoReset = () => {
    if (!undoHistory) return;
    setHistory(undoHistory);
    setActiveId(undoHistory[undoHistory.length - 1]?.id ?? SAMPLE_ENTRY.id);
    setUndoHistory(null);
  };

  useEffect(() => {
    if (!undoHistory) return;
    const timer = window.setTimeout(() => setUndoHistory(null), 10000);
    return () => window.clearTimeout(timer);
  }, [undoHistory]);

  const exportActions = [
    {
      label: "JSON",
      run: () => downloadFile("venture_evaluation.json", JSON.stringify(report, null, 2), "application/json"),
    },
    { label: "Markdown", run: () => downloadFile("venture_evaluation.md", buildMarkdownReport(report), "text/markdown") },
    { label: "HTML", run: () => downloadFile("venture_evaluation.html", buildPrintableHtml(report), "text/html") },
  ];

  return (
    <div className="min-h-screen bg-[var(--ground)] text-[var(--text)] md:grid md:grid-cols-[228px_minmax(0,1fr)]">
      {/* Left Sidebar — tinted L-frame chrome, folds to sheet on mobile */}
      <aside
        id="app-nav"
        {...(mobileMenuOpen ? { role: "dialog", "aria-modal": true, "aria-label": "Navigation" } : {})}
        className={`${
          mobileMenuOpen ? "fixed inset-0 z-40 flex bg-[var(--surface)]" : "hidden"
        } flex-col px-3 py-4 md:sticky md:top-0 md:flex md:h-screen md:bg-transparent`}
      >
        <div className="flex items-center justify-between px-2 pb-4">
          <div className="flex items-center gap-2.5">
            <VentureLogo />
            <div>
              <div className="text-[14px] font-semibold leading-none tracking-[-0.01em]">
                VentureLens
              </div>
              <div className="mt-1 text-[12px] leading-none text-[var(--muted)]">
                Venture triage
              </div>
            </div>
          </div>
          <button
            ref={closeNavRef}
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex size-10 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--raised)] md:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => selectNav(item.id)}
                className={`flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-[14px] transition-colors ${
                  active
                    ? "bg-[var(--active)] font-medium text-[var(--text)]"
                    : "text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
                }`}
              >
                <Icon className="size-4 shrink-0 stroke-[1.6]" />
                <span className="truncate">{item.label}</span>
                {item.count !== undefined && (
                  <span className="tabular ml-auto text-[12px] text-[var(--muted)]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-2">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-[var(--faint)]">
            <span>Evaluated ventures</span>
            {history.some((h) => !h.isSample) && (
              <button
                type="button"
                onClick={resetHistory}
                className="inline-flex min-h-6 cursor-pointer items-center text-[12px] text-[var(--muted)] hover:text-[var(--text)]"
              >
                Clear all
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            {history.map((entry) => {
              const selected = entry.id === activeEntry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setActiveId(entry.id);
                    setView("overview");
                    setMobileMenuOpen(false);
                  }}
                  className={`flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] transition-colors ${
                    selected
                      ? "bg-[var(--active)] font-medium text-[var(--text)]"
                      : "text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
                  }`}
                >
                  <span className="truncate">{entry.report.idea}</span>
                  <span className="tabular shrink-0 text-[12px] text-[var(--muted)]">
                    {entry.report.viability_score ?? "—"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-auto space-y-2 px-2 pt-4">
          <button
            type="button"
            onClick={() => setShowKeys((s) => !s)}
            className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
          >
            <KeyRound className="size-4 stroke-[1.6]" />
            <span>Session API keys</span>
          </button>
          <div className="flex items-center gap-2 px-2 py-1 text-[12px] text-[var(--muted)]">
            <span
              className={`size-2 rounded-full ${
                apiReady ? "bg-[var(--positive)]" : "bg-[var(--negative)]"
              }`}
            />
            <span>{apiReady === null ? "Checking API…" : apiReady ? "API connected" : "API offline (port 8000)"}</span>
          </div>
        </div>
      </aside>

      {/* Right Column: Top bar (48px, same frame ground, no divider) + Inset White Sheet */}
      <div className="flex min-w-0 flex-col" inert={mobileMenuOpen}>
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
              aria-controls="app-nav"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex size-10 items-center justify-center rounded-md text-[var(--text)] hover:bg-[var(--raised)] md:hidden"
            >
              <Menu className="size-4" />
            </button>
            <span className="truncate text-[13px] text-[var(--muted)]">
              {report.stage || "Venture"} · {report.business_model || "Model"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1.5 lg:flex">
              {exportActions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.run}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--control)] bg-[var(--surface)] px-2.5 text-[12px] font-medium hover:bg-[var(--raised)]"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  {action.label}
                </button>
              ))}
            </div>
            <details className="relative lg:hidden">
              <summary
                aria-label="Export report"
                className="inline-flex size-10 cursor-pointer list-none items-center justify-center rounded-[6px] border border-[var(--control)] bg-[var(--surface)] hover:bg-[var(--raised)] [&::-webkit-details-marker]:hidden"
              >
                <Download className="size-4" aria-hidden="true" />
              </summary>
              <div className="absolute right-0 z-30 mt-1 w-40 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                {exportActions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    onClick={(e) => {
                      action.run();
                      e.currentTarget.closest("details")?.removeAttribute("open");
                    }}
                    className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[13px] hover:bg-[var(--raised)]"
                  >
                    Download {action.label}
                  </button>
                ))}
              </div>
            </details>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] hover:bg-[var(--raised)] sm:w-auto sm:px-2.5"
            >
              {theme === "dark" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <button
              type="button"
              onClick={() => selectNav("pitch")}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[var(--primary)] px-3 text-[13px] font-medium text-[var(--primary-ink)] hover:opacity-90"
            >
              <Plus className="size-3.5" />
              New pitch
            </button>
          </div>
        </header>

        {/* Inset White Sheet — 16px corners, 1px #e8eaec edge, zero shadow */}
        <main className="mx-2 mb-2 min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 md:ml-0">
          {showKeys && (
            <div className="mb-6 rounded-lg border border-[var(--border)] bg-[var(--raised)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-semibold">Session-only API overrides</span>
                <button
                  type="button"
                  onClick={() => setShowKeys(false)}
                  className="cursor-pointer text-[12px] text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="key-gemini" className="text-[12px] font-medium text-[var(--muted)]">GEMINI_API_KEY</label>
                  <Input
                    id="key-gemini"
                    type="password"
                    className="id-tag h-9 border-[var(--control)] bg-[var(--surface)]"
                    placeholder="Uses backend .env when blank"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="key-serpapi" className="text-[12px] font-medium text-[var(--muted)]">SERPAPI_KEY (optional)</label>
                  <Input
                    id="key-serpapi"
                    type="password"
                    className="id-tag h-9 border-[var(--control)] bg-[var(--surface)]"
                    placeholder="Uses Gemini Search grounding when blank"
                    value={serpapiKey}
                    onChange={(e) => setSerpapiKey(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {activeEntry.isSample && view !== "pitch" && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warning-border)] bg-[var(--pill-warning-bg)] px-3.5 py-2 text-[12px] text-[var(--pill-warning-ink)]">
              <span>
                Showing specimen dossier so metrics and charts are interactive immediately.
              </span>
              <button
                type="button"
                onClick={() => selectNav("pitch")}
                className="inline-flex min-h-6 cursor-pointer items-center font-semibold underline underline-offset-2"
              >
                Evaluate your own pitch
              </button>
            </div>
          )}

          {failedSections.length > 0 && view !== "pitch" && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--pill-negative-bg)] px-3.5 py-2 text-[12px] text-[var(--pill-negative-ink)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="size-3.5" />
                {failedSections.join(", ")} analysis returned unreadable output, so some sections below are missing.
              </span>
              <button
                type="button"
                onClick={openPitchWithCurrent}
                className="inline-flex min-h-6 cursor-pointer items-center font-semibold underline underline-offset-2"
              >
                Re-run evaluation
              </button>
            </div>
          )}

          {/* OVERVIEW SCREEN */}
          {view === "overview" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0 max-w-3xl">
                  <h1 className="text-[22px] leading-snug font-semibold tracking-[-0.01em] text-[var(--text)]">
                    {shortTitle(report)}
                  </h1>
                  <p className="mt-1 text-[14px] text-[var(--muted)]">
                    {report.idea} · {report.target_market || "Target market unspecified"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openPitchWithCurrent}
                    className="inline-flex h-8 cursor-pointer items-center rounded-[6px] border border-[var(--control)] bg-[var(--surface)] px-3 text-[13px] font-medium hover:bg-[var(--raised)]"
                  >
                    Edit &amp; re-run
                  </button>
                </div>
              </div>

              {/* Divided 4-Cell KPI Strip — label over value, 1px internal dividers, zero icon circles */}
              <div className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] lg:grid-cols-4">
                <div className="p-4 lg:border-r lg:border-[var(--border)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[var(--muted)]">Viability index</span>
                    {report.viability_label && (
                      <span
                        className={`inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ${statusPillClasses(
                          report.viability_score
                        )}`}
                      >
                        {report.viability_label}
                      </span>
                    )}
                  </div>
                  <div className="tabular mt-1.5 flex items-baseline gap-1 text-[32px] leading-tight font-medium">
                    {report.viability_score !== null ? (
                      <CountUp
                        key={activeEntry.id}
                        to={report.viability_score}
                        decimals={1}
                        duration={0.45}
                        trigger="load"
                      />
                    ) : (
                      <span>—</span>
                    )}
                    <span className="text-[15px] font-normal text-[var(--muted)]">/ 10</span>
                  </div>
                </div>

                <div className="border-l border-[var(--border)] p-4 lg:border-l-0 lg:border-r">
                  <div className="text-[13px] text-[var(--muted)]">LTV : CAC</div>
                  <div className="tabular mt-1.5 text-[24px] leading-tight font-normal">
                    {overviewSim.ltv_cac_ratio !== null ? `${overviewSim.ltv_cac_ratio}x` : "—"}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--muted)]">
                    LTV ${overviewSim.ltv.toLocaleString()}
                  </div>
                </div>

                <div className="border-t border-[var(--border)] p-4 lg:border-t-0 lg:border-r">
                  <div className="text-[13px] text-[var(--muted)]">CAC payback</div>
                  <div className="tabular mt-1.5 text-[24px] leading-tight font-normal">
                    {overviewSim.payback_months !== null ? `${overviewSim.payback_months} mo` : "—"}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--muted)]">
                    {overviewSim.cashflow_positive_month
                      ? `Net positive M${overviewSim.cashflow_positive_month}`
                      : "Negative in 24m"}
                  </div>
                </div>

                <div className="border-t border-l border-[var(--border)] p-4 lg:border-t-0 lg:border-l-0">
                  <div className="text-[13px] text-[var(--muted)]">Break-even users</div>
                  <div className="tabular mt-1.5 text-[24px] leading-tight font-normal">
                    {overviewSim.breakeven_customers !== null
                      ? overviewSim.breakeven_customers.toLocaleString()
                      : "—"}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--muted)]">
                    Covers fixed monthly burn
                  </div>
                </div>
              </div>

              {/* Idea Anatomy & Demand-Supply Balance */}
              {(ideaAnatomy || demandSupplyBalance || demandDynamics || supplyDynamics) && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[16px] font-semibold">Idea anatomy &amp; Demand-Supply</h2>
                      {demandSupplyBalance?.primary_constraint && (
                        <span className="inline-flex h-5 items-center rounded-full bg-[var(--pill-warning-bg)] px-2 text-[11px] font-medium text-[var(--pill-warning-ink)]">
                          {demandSupplyBalance.primary_constraint}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setView("market")}
                      className="inline-flex min-h-6 cursor-pointer items-center text-[12px] font-medium text-[var(--brand)] hover:underline"
                    >
                      Full market breakdown
                    </button>
                  </div>

                  {ideaAnatomy && (
                    <div className="border-b border-[var(--rule)] pb-4">
                      {ideaAnatomy.plain_english_explanation && (
                        <p className="mb-4 text-[14px] leading-relaxed text-[var(--text)]">
                          {ideaAnatomy.plain_english_explanation}
                        </p>
                      )}
                      <div className="grid gap-4 sm:grid-cols-3">
                        <DetailCell label="What it does" value={ideaAnatomy.what_it_does || "Not specified"} />
                        <DetailCell label="Problem solved" value={ideaAnatomy.problem_solved || "Not specified"} />
                        <DetailCell label="Today's workaround" value={ideaAnatomy.current_workaround} />
                        <DetailCell label="Who buys vs. who uses" value={ideaAnatomy.buyer_vs_user} />
                        <div className="space-y-1">
                          <div className="text-[12px] font-medium text-[var(--muted)]">Market category</div>
                          <p className="text-[13px] font-medium text-[var(--text)]">
                            {ideaAnatomy.market_category || report.business_model || "Unspecified"}
                          </p>
                          {ideaAnatomy.sub_vertical && (
                            <p className="text-[12px] text-[var(--muted)]">{ideaAnatomy.sub_vertical}</p>
                          )}
                        </div>
                        <DetailCell label="Why now" value={ideaAnatomy.why_now} />
                      </div>
                      {(ideaAnatomy.key_assumptions?.length ?? 0) > 0 && (
                        <div className="mt-4 rounded-md bg-[var(--raised)] px-3 py-2.5">
                          <div className="mb-1 text-[12px] font-medium text-[var(--muted)]">
                            Assumptions made by the analyst
                          </div>
                          <ul className="list-disc space-y-0.5 pl-4 text-[12px] leading-relaxed text-[var(--text)]">
                            {ideaAnatomy.key_assumptions?.map((a, i) => <li key={i}>{a}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {(demandDynamics || supplyDynamics) && (
                    <div className="grid gap-4 pt-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-medium text-[var(--muted)]">Demand drivers</span>
                          {demandDynamics?.urgency && (
                            <span className="text-[11px] font-medium text-[var(--brand)]">
                              Urgency: {demandDynamics.urgency}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] leading-relaxed text-[var(--text)]">
                          {demandDynamics?.willingness_to_pay_signal ||
                            demandDynamics?.buying_triggers?.[0] ||
                            "Not specified"}
                        </p>
                        {demandDynamics?.demand_type && (
                          <p className="text-[12px] text-[var(--muted)]">
                            Pattern: {demandDynamics.demand_type}
                          </p>
                        )}
                        {(demandDynamics?.substitutes?.length ?? 0) > 0 && (
                          <p className="text-[12px] text-[var(--muted)]">
                            Instead they use: {demandDynamics?.substitutes?.join(", ")}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[12px] font-medium text-[var(--muted)]">Supply &amp; fulfillment</div>
                        <p className="text-[13px] leading-relaxed text-[var(--text)]">
                          {supplyDynamics?.fulfillment_mechanism || "Not specified"}
                        </p>
                        {(supplyDynamics?.cold_start_requirement ||
                          supplyDynamics?.capacity_and_bottlenecks?.[0]) && (
                          <p className="text-[12px] text-[var(--muted)]">
                            Bottleneck:{" "}
                            {supplyDynamics.cold_start_requirement ||
                              supplyDynamics.capacity_and_bottlenecks?.[0]}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {demandSupplyBalance?.constraint_explanation && (
                    <div className="mt-4 border-t border-[var(--rule)] pt-3 text-[12px] leading-relaxed text-[var(--muted)]">
                      <span className="font-medium text-[var(--text)]">Balance insight: </span>
                      {demandSupplyBalance.constraint_explanation}
                      {demandSupplyBalance.unit_throughput_metric && (
                        <div className="mt-1.5">
                          <span className="font-medium text-[var(--text)]">Track: </span>
                          {demandSupplyBalance.unit_throughput_metric}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 1fr + 360px Right Rail */}
              <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-6">
                  {/* Main Chart Card */}
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[16px] font-semibold">
                          24-month {overviewSeries === "cash_balance" ? "cash runway" : "monthly revenue"}
                        </h2>
                        <p className="text-[12px] text-[var(--muted)]">
                          Month 24 projected:{" "}
                          <span className="tabular font-medium text-[var(--text)]">
                            $
                            {(overviewSeries === "cash_balance"
                              ? latestSimPoint?.cash_balance ?? 0
                              : latestSimPoint?.mrr ?? 0
                            ).toLocaleString()}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-lg bg-[var(--raised)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setOverviewSeries("cash_balance")}
                            className={`h-7 cursor-pointer rounded-md px-2.5 text-[12px] font-medium ${
                              overviewSeries === "cash_balance"
                                ? "bg-[var(--surface)] text-[var(--text)]"
                                : "text-[var(--muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            Cash
                          </button>
                          <button
                            type="button"
                            onClick={() => setOverviewSeries("mrr")}
                            className={`h-7 cursor-pointer rounded-md px-2.5 text-[12px] font-medium ${
                              overviewSeries === "mrr"
                                ? "bg-[var(--surface)] text-[var(--text)]"
                                : "text-[var(--muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            MRR
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setView("economics")}
                          className="inline-flex min-h-6 cursor-pointer items-center text-[12px] font-medium text-[var(--brand)] hover:underline"
                        >
                          Tune model
                        </button>
                      </div>
                    </div>

                    <RunwayChart data={overviewSim.series} dataKey={overviewSeries} height={210} />
                  </div>

                  {/* 5-Pillar Horizontal Bar List */}
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="text-[16px] font-semibold">Viability pillars</h2>
                      <span className="text-[12px] text-[var(--muted)]">Scale out of 10</span>
                    </div>
                    {breakdownItems.length > 0 ? (
                      <div className="space-y-3.5">
                        {breakdownItems.map((item) => (
                          <div key={item.dim} className="space-y-1">
                            <div className="text-[13px] font-medium capitalize text-[var(--text)]">
                              {item.dim}
                            </div>
                            <div className="flex items-center gap-2">
                              <div
                                className="h-2.5 rounded-[4px] bg-[var(--brand)]"
                                style={{ width: `${Math.max(4, item.val * 8.8)}%` }}
                              />
                              <span className="tabular text-[13px] font-medium text-[var(--text)]">
                                {item.val.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[13px] text-[var(--muted)]">
                        Sub-dimension scores not returned for this run.
                      </p>
                    )}
                  </div>

                </div>

                {/* Right Rail — First Rejection Risk + Validation Queue */}
                <div className="space-y-6">
                  <div>
                    <h2 className="mb-2 text-[14px] font-semibold text-[var(--text)]">
                      First rejection risk
                    </h2>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
                      {killer ? (
                        <div className="space-y-2.5 text-[13px]">
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pill-negative-bg)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--pill-negative-ink)]">
                            <AlertTriangle className="size-3.5" />
                            Primary killer
                          </div>
                          <div className="text-[15px] font-semibold text-[var(--text)]">
                            {killer.primary_killer || "Unspecified"}
                          </div>
                          <p className="leading-relaxed text-[var(--muted)]">{killer.why_it_kills}</p>
                          {killer.evidence_needed_to_disprove && (
                            <div className="border-t border-[var(--rule)] pt-2.5">
                              <span className="text-[12px] font-medium text-[var(--text)]">
                                Evidence to disprove:{" "}
                              </span>
                              <span className="text-[12px] text-[var(--muted)]">
                                {killer.evidence_needed_to_disprove}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-[13px] text-[var(--muted)]">No pre-mortem risk returned.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-[14px] font-semibold text-[var(--text)]">
                        Validation queue
                      </h2>
                      <span className="text-[12px] text-[var(--muted)]">
                        {experiments.length} tests
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--rule)] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4">
                      {experiments.length > 0 ? (
                        experiments.map((exp, idx) => (
                          <div key={idx} className="py-3.5">
                            <div className="flex items-start gap-2">
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" />
                              <div className="space-y-1 text-[13px]">
                                <div className="font-medium text-[var(--text)]">
                                  {exp.experiment}
                                </div>
                                {(exp.side_tested || exp.target_metric) && (
                                  <div className="text-[12px] text-[var(--muted)]">
                                    {exp.side_tested ? `[${exp.side_tested}] ` : ""}
                                    {exp.target_metric ? `Metric: ${exp.target_metric}` : ""}
                                  </div>
                                )}
                                {exp.pass_threshold && (
                                  <div className="text-[12px] font-medium text-[var(--positive)]">
                                    Pass bar: {exp.pass_threshold}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="py-4 text-[13px] text-[var(--muted)]">
                          No experiments listed.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PITCH LAB SCREEN */}
          {view === "pitch" && (
            <div className="mx-auto max-w-4xl space-y-6">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Pitch lab</h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Runs competitor/pain search, parallel market &amp; financial analysis, and advisor pre-mortem synthesis.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[var(--muted)]">Starter presets:</span>
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="h-7 cursor-pointer rounded-full border border-[var(--border)] bg-[var(--raised)] px-3 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--active)]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5 md:col-span-2">
                    <label htmlFor="pitch-idea" className="text-[13px] font-medium">Idea description</label>
                    <Textarea
                      id="pitch-idea"
                      rows={4}
                      className="border-[var(--control)] bg-[var(--surface)]"
                      placeholder="What problem do you solve, for whom, and how do you monetize?"
                      value={idea}
                      onChange={(e) => setIdea(e.target.value)}
                    />
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label htmlFor="pitch-stage" className="text-[13px] font-medium">Stage</label>
                      <Select value={stage} onValueChange={(v) => v && setStage(v)}>
                        <SelectTrigger id="pitch-stage" className="h-9 w-full border-[var(--control)] bg-[var(--surface)]">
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
                      <label htmlFor="pitch-model" className="text-[13px] font-medium">Business model</label>
                      <Select value={businessModel} onValueChange={(v) => v && setBusinessModel(v)}>
                        <SelectTrigger id="pitch-model" className="h-9 w-full border-[var(--control)] bg-[var(--surface)]">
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
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label htmlFor="pitch-market" className="text-[13px] font-medium">Target market</label>
                    <Input
                      id="pitch-market"
                      className="h-9 border-[var(--control)] bg-[var(--surface)]"
                      placeholder="e.g. US SMB accounting firms"
                      value={targetMarket}
                      onChange={(e) => setTargetMarket(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="pitch-competitors" className="text-[13px] font-medium">Known competitors</label>
                    <Input
                      id="pitch-competitors"
                      className="h-9 border-[var(--control)] bg-[var(--surface)]"
                      placeholder="Comma-separated names"
                      value={competitors}
                      onChange={(e) => setCompetitors(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="pitch-notes" className="text-[13px] font-medium">Distribution / pricing notes</label>
                    <Input
                      id="pitch-notes"
                      className="h-9 border-[var(--control)] bg-[var(--surface)]"
                      placeholder="Edge, pricing model, or constraints"
                      value={extraInfo}
                      onChange={(e) => setExtraInfo(e.target.value)}
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-[13px] text-[var(--negative)]">
                    {error}
                  </p>
                )}
                {/* Persistent status region so screen readers announce the long-running evaluation. */}
                <div role="status">
                  {loading && (
                    <div className="rounded-md border border-[var(--border)] bg-[var(--raised)] px-3 py-2 text-[12px] text-[var(--muted)]">
                      Fetching live search signals, running parallel Market &amp; Financial analysis, and synthesizing advisor verdict…
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12px] text-[var(--muted)]">
                    {apiReady ? "Connected to FastAPI on port 8000" : "Start FastAPI (port 8000) to run live evaluations"}
                  </span>
                  <button
                    type="button"
                    onClick={handleEvaluate}
                    disabled={loading}
                    className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[6px] bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-ink)] hover:opacity-90 disabled:opacity-50"
                  >
                    {loading ? "Evaluating…" : "Run evaluation"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* UNIT ECONOMICS SCREEN */}
          {view === "economics" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Unit economics</h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Deterministic LTV, payback, break-even, and 24-month cashflow stress testing for {report.idea}.
                </p>
              </div>
              <SimulatorPanel key={activeEntry.id} report={report} />
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="mb-3 text-[16px] font-semibold">Financial model &amp; scenarios</h2>
                <StructuredDetails data={report.financial_analysis} />
              </div>
            </div>
          )}

          {/* MARKET & SOURCES SCREEN */}
          {view === "market" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Market &amp; sources</h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Startup anatomy, Demand and Supply dynamics, competitive landscape, and verified search links.
                </p>
              </div>

              {marketSize && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                  <div className="grid grid-cols-3">
                    {(["tam", "sam", "som"] as const).map((k, i) => (
                      <div key={k} className={`p-4 ${i > 0 ? "border-l border-[var(--border)]" : ""}`}>
                        <div className="text-[13px] text-[var(--muted)] uppercase">{k}</div>
                        <div className="tabular mt-1.5 text-[22px] leading-tight font-normal">
                          {marketSize[k] || "—"}
                        </div>
                      </div>
                    ))}
                  </div>
                  {(marketSize.method || marketSize.confidence) && (
                    <p className="border-t border-[var(--border)] px-4 py-2.5 text-[12px] leading-relaxed text-[var(--muted)]">
                      {marketSize.confidence && (
                        <span className="font-medium text-[var(--text)]">Confidence: {marketSize.confidence}. </span>
                      )}
                      {marketSize.method}
                    </p>
                  )}
                </div>
              )}

              {(ideaAnatomy || demandDynamics || supplyDynamics || demandSupplyBalance) && (
                <div className="grid gap-4 md:grid-cols-2">
                  {(
                    [
                      ["Idea breakdown", ideaAnatomy],
                      ["Demand: who buys and why", demandDynamics],
                      ["Supply: who delivers and limits", supplyDynamics],
                      ["Demand-supply balance", demandSupplyBalance],
                    ] as const
                  ).map(([title, data]) =>
                    data ? (
                      <div key={title} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                        <h2 className="mb-3 text-[15px] font-semibold">{title}</h2>
                        <StructuredDetails data={data} />
                      </div>
                    ) : null
                  )}
                </div>
              )}

              {evidenceNotes && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                  <h2 className="mb-3 text-[16px] font-semibold">What is evidence vs. estimate</h2>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <div className="mb-2 text-[12px] font-medium text-[var(--positive)]">Backed by search</div>
                      <StructuredDetails data={evidenceNotes.verified_from_search ?? "None reported."} />
                    </div>
                    <div>
                      <div className="mb-2 text-[12px] font-medium text-[var(--muted)]">Model estimate</div>
                      <StructuredDetails data={evidenceNotes.estimated_by_model ?? "None reported."} />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid items-start gap-6 lg:grid-cols-12">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-8">
                  <h2 className="mb-3 text-[16px] font-semibold">Market &amp; competitive analysis</h2>
                  <StructuredDetails data={marketRemainder} />
                </div>

                <div className="space-y-6 lg:col-span-4">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                    <h2 className="mb-3 text-[16px] font-semibold">
                      Grounded sources ({report.sources?.length ?? 0})
                    </h2>
                    {report.sources?.length > 0 ? (
                      <ul className="divide-y divide-[var(--rule)] text-[13px]">
                        {report.sources.map((s, i) => (
                          <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                            <a
                              href={s.link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-start gap-1.5 font-medium text-[var(--brand)] hover:underline"
                            >
                              <span>{s.title || s.link}</span>
                              <ExternalLink className="mt-0.5 size-3.5 shrink-0" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[13px] text-[var(--muted)]">No search citations attached.</p>
                    )}
                  </div>

                  {(report.advisor?.recommendations || report.advisor?.executive_summary) && (
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                      <h2 className="mb-3 text-[16px] font-semibold">Advisor summary</h2>
                      <StructuredDetails
                        data={{
                          ...(report.advisor.executive_summary ?? {}),
                          ...(report.advisor.recommendations ?? {}),
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PIVOT COACH SCREEN */}
          {view === "coach" && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Pivot coach</h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Interrogate assumptions or test segment and pricing pivots grounded in this dossier.
                </p>
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                <div className="mb-4 max-h-[380px] min-h-[200px] space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--raised)] p-4">
                  {activeEntry.chat.length === 0 ? (
                    <p className="text-[13px] text-[var(--muted)]">
                      Ask a follow-up question, e.g. “What changes if we target corporate event agencies on $199/mo retainers?”
                    </p>
                  ) : (
                    activeEntry.chat.map((turn, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg p-3 text-[14px] ${
                          turn.role === "user"
                            ? "ml-10 bg-[var(--primary)] text-[var(--primary-ink)]"
                            : "mr-10 border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                        }`}
                      >
                        <div className="mb-1 text-[11px] font-medium opacity-70">
                          {turn.role === "user" ? "Founder" : "Coach"}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{turn.content}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex gap-2">
                  <Input
                    className="h-9 border-[var(--control)] bg-[var(--surface)]"
                    aria-label="Follow-up question for the coach"
                    placeholder="Ask a follow-up question…"
                    value={coachInput}
                    onChange={(e) => setCoachInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleFollowUp()}
                  />
                  <button
                    type="button"
                    onClick={handleFollowUp}
                    disabled={coachBusy || !coachInput.trim()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-ink)] hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="size-3.5" />
                    {coachBusy ? "Thinking…" : "Ask"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* COMPARE RUNS SCREEN */}
          {view === "compare" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Compare runs</h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  Side-by-side ranking across evaluated venture pitches. Click a row to open its dossier.
                </p>
              </div>
              <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[12px] font-normal text-[var(--muted)]">
                      <th className="px-4 py-2.5">Venture</th>
                      <th className="px-4 py-2.5">Stage / model</th>
                      <th className="px-4 py-2.5">Top rejection risk</th>
                      <th className="px-4 py-2.5 text-right">Viability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((entry) => (
                      <tr
                        key={entry.id}
                        onClick={() => {
                          setActiveId(entry.id);
                          setView("overview");
                        }}
                        className="cursor-pointer border-b border-[var(--rule)] last:border-0 hover:bg-[var(--raised)]"
                      >
                        <td className="max-w-md px-4 py-3 font-medium">
                          <span className="line-clamp-2">{entry.report.idea}</span>
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)]">
                          {entry.report.stage || "—"} · {entry.report.business_model || "—"}
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)]">
                          {entry.report.advisor?.first_rejection_risk?.primary_killer || "—"}
                        </td>
                        <td className="tabular px-4 py-3 text-right font-medium">
                          {entry.report.viability_score !== null ? `${entry.report.viability_score}/10` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {undoHistory && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-[var(--primary)] py-2 pr-2 pl-4 text-[13px] text-[var(--primary-ink)] shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
            <span>
              {(() => {
                const n = undoHistory.filter((h) => !h.isSample).length;
                return `Cleared ${n} saved evaluation${n === 1 ? "" : "s"}.`;
              })()}
            </span>
            <button
              type="button"
              onClick={undoReset}
              className="inline-flex h-8 cursor-pointer items-center rounded-md px-3 font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
