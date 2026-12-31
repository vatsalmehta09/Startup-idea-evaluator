import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import {
  Bookmark,
  Download,
  FileText,
  GitCompare,
  KeyRound,
  Moon,
  Sun,
  Trash2,
} from "lucide-react";
import { shortTitle, statusPillClasses } from "@/lib/formatters";
import type { HistoryEntry } from "@/types";

export type TopScreen = "pitch" | "report" | "compare";
export type ThemeMode = "light" | "dark";

interface HeaderBarProps {
  screen: TopScreen;
  history: HistoryEntry[];
  activeId: string;
  theme: ThemeMode;
  apiReady: boolean | null;
  showSavedMenu: boolean;
  setShowSavedMenu: (next: boolean | ((v: boolean) => boolean)) => void;
  showExportMenu: boolean;
  setShowExportMenu: (next: boolean | ((v: boolean) => boolean)) => void;
  showKeys: boolean;
  setShowKeys: (next: boolean | ((v: boolean) => boolean)) => void;
  onGoScreen: (next: TopScreen) => void;
  onSelectEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onResetHistory: () => void;
  onToggleTheme: () => void;
  onOpenMemoPreview: () => void;
  onDownloadHtml: () => void;
  onDownloadMarkdown: () => void;
  onDownloadJson: () => void;
}

function VentureLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 256 256" fill="none" aria-hidden="true" className="shrink-0">
      <path fill="var(--text)" d="M 78.87 40.9 A 100 100 0 0 1 177.13 40.9 L 128 126 Z" />
      <path fill="var(--brand)" d="M 57.94 56.65 A 100 100 0 1 0 198.06 56.65 L 128 178 Z" />
    </svg>
  );
}

export function HeaderBar({
  screen,
  history,
  activeId,
  theme,
  apiReady,
  showSavedMenu,
  setShowSavedMenu,
  showExportMenu,
  setShowExportMenu,
  showKeys,
  setShowKeys,
  onGoScreen,
  onSelectEntry,
  onDeleteEntry,
  onResetHistory,
  onToggleTheme,
  onOpenMemoPreview,
  onDownloadHtml,
  onDownloadMarkdown,
  onDownloadJson,
}: HeaderBarProps) {
  const savedMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showSavedMenu && savedMenuRef.current && !savedMenuRef.current.contains(target)) {
        setShowSavedMenu(false);
      }
      if (showExportMenu && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setShowExportMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSavedMenu(false);
        setShowExportMenu(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [showSavedMenu, showExportMenu, setShowSavedMenu, setShowExportMenu]);

  const navItems: { id: TopScreen; label: string }[] = [
    { id: "pitch", label: "Pitch Lab" },
    { id: "report", label: "Dossier" },
    ...(history.length >= 2 ? [{ id: "compare" as TopScreen, label: "Compare" }] : []),
  ];

  const keyLabel =
    apiReady === true ? "Keys (online)" : apiReady === false ? "Keys (offline)" : "API keys";

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--chrome)]">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <button
            type="button"
            onClick={() => onGoScreen("pitch")}
            className="flex min-w-0 shrink-0 cursor-pointer items-center gap-2 rounded-md py-1 text-left"
          >
            <VentureLogo />
            <span className="truncate font-display text-[15px] font-semibold tracking-[-0.025em] text-[var(--text)]">
              VentureLens
            </span>
          </button>

          <nav aria-label="Primary" className="hidden h-14 items-center gap-1 sm:flex">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onGoScreen(item.id)}
                  className={`relative inline-flex h-14 cursor-pointer items-center px-3 text-[13.5px] font-medium transition-colors ${
                    active ? "text-[var(--text)]" : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="top-nav-underline"
                      transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
                      className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--brand)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Saved Ventures Popover */}
          <div ref={savedMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExportMenu(false);
                setShowSavedMenu((v) => !v);
              }}
              aria-expanded={showSavedMenu}
              aria-label={`Saved ventures (${history.length})`}
              className="vl-press inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--text)] hover:border-[var(--control)] sm:h-8"
            >
              <Bookmark className="size-3.5 text-[var(--muted)]" />
              <span className="hidden md:inline">Saved</span>
              <span className="tabular rounded bg-[var(--raised)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                {history.length}
              </span>
            </button>

            {showSavedMenu && (
              <div className="vl-popover absolute right-0 z-40 mt-2 w-76 rounded-[12px] p-2">
                <div className="flex items-center justify-between px-2 py-1.5 text-[12px] font-medium text-[var(--muted)]">
                  <span>Saved ventures</span>
                  {history.some((h) => !h.isSample) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSavedMenu(false);
                        onResetHistory();
                      }}
                      className="cursor-pointer text-[12px] text-[var(--muted)] hover:text-[var(--negative)]"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="vl-scroll max-h-72 space-y-0.5 overflow-y-auto py-1">
                  {[...history].reverse().map((entry) => {
                    const isCurrent = screen === "report" && entry.id === activeId;
                    return (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-1.5 rounded-[8px] px-2.5 py-2 text-[13px] ${
                          isCurrent
                            ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-ink)]"
                            : "hover:bg-[var(--raised)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setShowSavedMenu(false);
                            onSelectEntry(entry.id);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                        >
                          <span className="truncate">
                            {shortTitle(entry.report)}
                            {entry.isSample ? " (sample)" : ""}
                          </span>
                          {entry.report.viability_score !== null && (
                            <span
                              className={`tabular shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${statusPillClasses(
                                entry.report.viability_score
                              )}`}
                            >
                              {entry.report.viability_score}
                            </span>
                          )}
                        </button>
                        {history.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Delete ${shortTitle(entry.report)}`}
                            onClick={() => onDeleteEntry(entry.id)}
                            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--pill-negative-bg)] hover:text-[var(--negative)]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {history.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSavedMenu(false);
                      onGoScreen("compare");
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--raised)] py-2 text-[12.5px] font-medium text-[var(--text)] hover:border-[var(--control)]"
                  >
                    <GitCompare className="size-3.5 text-[var(--brand)]" />
                    Compare all ({history.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Export Menu */}
          {screen !== "pitch" && (
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSavedMenu(false);
                  setShowExportMenu((v) => !v);
                }}
                aria-expanded={showExportMenu}
                aria-label="Export memo"
                className="vl-press inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] hover:border-[var(--control)] sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5"
              >
                <Download className="size-3.5 text-[var(--muted)]" />
                <span className="hidden md:inline">Export</span>
              </button>

              {showExportMenu && (
                <div className="vl-popover absolute right-0 z-40 mt-2 w-48 rounded-[12px] p-1.5 text-[13px]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onOpenMemoPreview();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                  >
                    <FileText className="size-3.5" />
                    Preview IC memo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadHtml();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--raised)]"
                  >
                    Download HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadMarkdown();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--raised)]"
                  >
                    Download Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadJson();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[var(--text)] hover:bg-[var(--raised)]"
                  >
                    Download JSON
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Session Keys */}
          <button
            type="button"
            onClick={() => setShowKeys((v) => !v)}
            aria-expanded={showKeys}
            aria-label={keyLabel}
            className={`vl-press inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border text-[13px] font-medium sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5 ${
              showKeys
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--control)]"
            }`}
          >
            <KeyRound className="size-3.5" />
            <span
              aria-hidden="true"
              className={`hidden size-1.5 rounded-full lg:inline-block ${
                apiReady === true
                  ? "bg-[var(--positive)]"
                  : apiReady === false
                  ? "bg-[var(--negative)]"
                  : "bg-[var(--control)]"
              }`}
            />
            <span className="hidden lg:inline">
              {apiReady === true ? "API online" : apiReady === false ? "API offline" : "API keys"}
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="vl-press inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--control)] sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5"
          >
            {theme === "dark" ? (
              <Sun className="size-3.5 text-[var(--warning)]" />
            ) : (
              <Moon className="size-3.5 text-[var(--muted)]" />
            )}
            <span className="hidden text-[13px] font-medium lg:inline">
              {theme === "dark" ? "Light" : "Dark"}
            </span>
          </button>
        </div>
      </div>

      {/* Compact Mobile Navigation Row (>= 44px touch target) */}
      <nav
        aria-label="Primary mobile"
        className="flex items-center gap-1 border-t border-[var(--rule)] px-3 sm:hidden"
      >
        {navItems.map((item) => {
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onGoScreen(item.id)}
              className={`relative inline-flex h-11 flex-1 cursor-pointer items-center justify-center text-[13.5px] font-medium ${
                active ? "text-[var(--brand)]" : "text-[var(--muted)]"
              }`}
            >
              <span>{item.label}</span>
              {active && (
                <span className="absolute right-3 bottom-0 left-3 h-[2px] rounded-full bg-[var(--brand)]" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
