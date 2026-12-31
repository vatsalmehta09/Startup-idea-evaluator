import { Fragment, type ReactNode } from "react";
import type { EvaluationReport } from "@/types";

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

export function fieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const words = key.replace(/_/g, " ").trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(ACRONYMS, (m) => m.toUpperCase());
}

export function statusPillClasses(score: number | null): string {
  if (score === null) return "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]";
  if (score >= 7.5) return "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]";
  if (score >= 5.0) return "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]";
  return "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]";
}

export function scoreToneColor(score: number | null): string {
  if (score === null) return "var(--muted)";
  if (score >= 7.5) return "var(--positive)";
  if (score >= 5.0) return "var(--warning)";
  return "var(--negative)";
}

export function shortTitle(report: EvaluationReport): string {
  if (report.title?.trim()) return report.title.trim();
  const words = report.idea.trim().split(/\s+/).filter(Boolean);
  let acc = "";
  for (const w of words.slice(0, 5)) {
    const next = acc ? `${acc} ${w}` : w;
    if (next.length > 32 && acc) break;
    acc = next;
  }
  return acc || "Venture dossier";
}

export function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[var(--text)]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="mono rounded bg-[var(--raised)] px-1 py-0.5 text-[0.9em] text-[var(--text)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={`${keyPrefix}-t-${i}`}>{tok}</Fragment>;
  });
}

/** Lightweight, injection-safe Markdown renderer returning React nodes (no dangerouslySetInnerHTML). */
export function renderSafeMarkdown(text: string): ReactNode {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (key: string) => {
    if (!listItems.length) return;
    const isOrdered = listItems[0].ordered;
    const items = listItems.map((item, idx) => (
      <li key={`${key}-li-${idx}`} className="leading-relaxed">
        {renderInlineMarkdown(item.text, `${key}-li-${idx}`)}
      </li>
    ));
    blocks.push(
      isOrdered ? (
        <ol key={key} className="my-2 list-decimal space-y-1.5 pl-5">
          {items}
        </ol>
      ) : (
        <ul key={key} className="my-2 list-disc space-y-1.5 pl-5">
          {items}
        </ul>
      )
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l-${idx}`);
      return;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length && listItems[0].ordered) flushList(`l-${idx}`);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }
    if (orderedMatch) {
      if (listItems.length && !listItems[0].ordered) flushList(`l-${idx}`);
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }
    flushList(`l-${idx}`);
    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <div
          key={`h-${idx}`}
          className="mt-3 mb-1 text-[13.5px] font-semibold text-[var(--text)] first:mt-0"
        >
          {renderInlineMarkdown(headingMatch[1], `h-${idx}`)}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="my-1.5 leading-relaxed first:mt-0 last:mb-0">
        {renderInlineMarkdown(line, `p-${idx}`)}
      </p>
    );
  });
  flushList("l-end");
  return blocks;
}
