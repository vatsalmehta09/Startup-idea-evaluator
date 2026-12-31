import {
  computeUnitEconomics,
  extractUnitEconomicsSeed,
  type EvaluationReport,
  type MarketSize,
} from "@/types";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeHttpUrl(raw?: string): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  try {
    const parsed = new URL(s);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? s : "";
  } catch {
    return "";
  }
}

interface CompetitorItem {
  name?: string;
  strengths?: string;
  weaknesses?: string;
}

function normalizeMemoFields(report: EvaluationReport) {
  const scoreStr =
    report.viability_score !== null
      ? `${report.viability_score}/10 (${report.viability_label ?? "Unlabeled"})`
      : "N/A";
  const m = report.market_analysis ?? {};
  const ideaU = m.idea_understanding;
  const ds = m.demand_supply_balance;
  const marketSize = m.market_summary?.market_size as MarketSize | string | undefined;
  const comps = (m.competitors ?? {}) as { direct_competitors?: CompetitorItem[] };
  const directComps = Array.isArray(comps.direct_competitors) ? comps.direct_competitors : [];

  const seed = extractUnitEconomicsSeed(report);
  const sim = computeUnitEconomics(seed, 24);
  const exec = report.advisor?.executive_summary;
  const thesis =
    (typeof exec?.venture_thesis === "string" && exec.venture_thesis) ||
    (typeof exec?.overall_assessment === "string" && exec.overall_assessment) ||
    "";
  const plainEnglish = ideaU?.plain_english_explanation || ideaU?.what_it_does || "";
  const assumptions = Array.isArray(ideaU?.key_assumptions) ? ideaU.key_assumptions : [];
  const killer = report.advisor?.first_rejection_risk;
  const experiments = report.advisor?.validation_experiments ?? [];
  const breakdown = report.advisor?.viability_assessment?.scoring_breakdown ?? {};
  const sources = (report.sources ?? [])
    .map((s) => ({ title: s.title || s.link, link: safeHttpUrl(s.link) }))
    .filter((s) => Boolean(s.link));

  return {
    scoreStr,
    thesis,
    plainEnglish,
    problem: ideaU?.problem_solved || "",
    assumptions,
    ds,
    marketSize,
    directComps,
    seed,
    sim,
    killer,
    experiments,
    breakdown,
    sources,
  };
}

export function buildMarkdownReport(report: EvaluationReport): string {
  const f = normalizeMemoFields(report);
  const parts: string[] = [
    "# VentureLens Evaluation Memo",
    `- **Idea:** ${report.idea}`,
    `- **Stage / Model:** ${report.stage || "Unspecified"} / ${report.business_model || "Unspecified"}`,
    `- **Target Market:** ${report.target_market || "Not specified"}`,
    `- **Viability Score:** ${f.scoreStr}`,
  ];
  if (f.thesis) parts.push("", "## Executive Verdict", f.thesis);
  if (f.plainEnglish || f.problem) {
    parts.push("", "## Idea Summary");
    if (f.plainEnglish) parts.push(`- **What it does:** ${f.plainEnglish}`);
    if (f.problem) parts.push(`- **Problem solved:** ${f.problem}`);
  }
  if (f.assumptions.length) {
    parts.push("", "## Key Assumptions");
    for (const a of f.assumptions) parts.push(`- ${a}`);
  }
  if (f.ds?.primary_constraint || f.ds?.constraint_explanation) {
    parts.push("", "## Demand & Supply Balance");
    if (f.ds.primary_constraint) parts.push(`- **Binding Constraint:** ${f.ds.primary_constraint}`);
    if (f.ds.constraint_explanation) parts.push(`- **Equilibrium:** ${f.ds.constraint_explanation}`);
    if (f.ds.unit_throughput_metric) parts.push(`- **Throughput Metric:** ${f.ds.unit_throughput_metric}`);
  }
  const breakdownEntries = Object.entries(f.breakdown);
  if (breakdownEntries.length) {
    parts.push("", "## Viability Breakdown");
    for (const [k, v] of breakdownEntries) {
      parts.push(`- **${k.replace(/_/g, " ")}:** ${String(v)}/10`);
    }
  }
  parts.push(
    "",
    "## Unit Economics Snapshot",
    `- **Price / Margin:** $${f.seed.monthly_price.toLocaleString()}/mo at ${f.seed.gross_margin_pct}% gross margin`,
    `- **LTV : CAC:** ${f.sim.ltv_cac_ratio ?? "—"}x (LTV $${f.sim.ltv.toLocaleString()} / CAC $${f.seed.cac.toLocaleString()})`,
    `- **Payback / Break-Even:** ${f.sim.payback_months ?? "—"} mo payback, ${f.sim.breakeven_customers ?? "—"} users`
  );
  if (f.marketSize && typeof f.marketSize === "object") {
    parts.push(
      "",
      "## Market Size (Bottom-Up)",
      `- **TAM:** ${f.marketSize.tam || "—"} | **SAM:** ${f.marketSize.sam || "—"} | **SOM:** ${f.marketSize.som || "—"}`
    );
    if (f.marketSize.confidence) parts.push(`- **Confidence:** ${f.marketSize.confidence}`);
    if (f.marketSize.method) parts.push(`- **Formula:** ${f.marketSize.method}`);
  } else if (typeof f.marketSize === "string" && f.marketSize.trim()) {
    parts.push("", "## Market Size", `- ${f.marketSize}`);
  }
  if (f.killer) {
    parts.push("", "## First Rejection Risk");
    if (f.killer.primary_killer) parts.push(`- **Primary Killer:** ${f.killer.primary_killer}`);
    if (f.killer.why_it_kills) parts.push(`- **Why It Kills:** ${f.killer.why_it_kills}`);
    if (f.killer.evidence_needed_to_disprove) {
      parts.push(`- **Evidence to Disprove:** ${f.killer.evidence_needed_to_disprove}`);
    }
  }
  if (f.experiments.length) {
    parts.push("", "## Validation Playbook");
    f.experiments.forEach((exp, idx) => {
      const side = exp.side_tested ? `[${exp.side_tested}] ` : "";
      const bar = exp.pass_threshold ? ` — Pass bar: ${exp.pass_threshold}` : "";
      parts.push(`${idx + 1}. ${side}${exp.experiment || ""}${bar}`);
    });
  }
  if (f.directComps.length) {
    parts.push("", "## Direct Competitors");
    for (const c of f.directComps.slice(0, 5)) {
      if (c.name) parts.push(`- **${c.name}** — Gap: ${c.weaknesses || c.strengths || "—"}`);
    }
  }
  if (f.sources.length) {
    parts.push("", "## Search Sources");
    for (const s of f.sources) parts.push(`- [${s.title}](${s.link})`);
  }
  return parts.join("\n");
}

export function buildPrintableHtml(report: EvaluationReport): string {
  const f = normalizeMemoFields(report);
  const subscoreRows = Object.entries(f.breakdown)
    .map(
      ([k, v]) =>
        `<tr><td style="text-transform:capitalize">${escapeHtml(k.replace(/_/g, " "))}</td><td class="num">${escapeHtml(String(v))}/10</td></tr>`
    )
    .join("");
  const assumptionItems = f.assumptions.map((a) => `<li>${escapeHtml(a)}</li>`).join("");
  const expItems = f.experiments
    .map(
      (exp) =>
        `<li><strong>${escapeHtml(exp.side_tested || "Test")}:</strong> ${escapeHtml(exp.experiment || "")}${
          exp.pass_threshold ? ` <span class="tag">Pass: ${escapeHtml(exp.pass_threshold)}</span>` : ""
        }</li>`
    )
    .join("");
  const compRows = f.directComps
    .slice(0, 5)
    .filter((c) => Boolean(c.name))
    .map(
      (c) =>
        `<tr><td><strong>${escapeHtml(c.name || "")}</strong></td><td>${escapeHtml(c.strengths || "—")}</td><td>${escapeHtml(c.weaknesses || "—")}</td></tr>`
    )
    .join("");
  const sourceItems = f.sources
    .map(
      (s) =>
        `<li><a href="${escapeHtml(s.link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)}</a></li>`
    )
    .join("");

  let marketBlock = "";
  if (f.marketSize && typeof f.marketSize === "object") {
    marketBlock = `<div class="kpis">
      <div><span>TAM</span><strong>${escapeHtml(f.marketSize.tam || "—")}</strong></div>
      <div><span>SAM</span><strong>${escapeHtml(f.marketSize.sam || "—")}</strong></div>
      <div><span>SOM</span><strong>${escapeHtml(f.marketSize.som || "—")}</strong></div>
    </div>${
      f.marketSize.confidence
        ? `<p class="muted"><strong>Confidence:</strong> ${escapeHtml(f.marketSize.confidence)}</p>`
        : ""
    }${f.marketSize.method ? `<p class="formula">${escapeHtml(f.marketSize.method)}</p>` : ""}`;
  } else if (typeof f.marketSize === "string" && f.marketSize.trim()) {
    marketBlock = `<p>${escapeHtml(f.marketSize)}</p>`;
  }

  const killerBlock = f.killer
    ? `<div class="risk">
        <p class="risk-label">First rejection risk</p>
        <p class="risk-title">${escapeHtml(f.killer.primary_killer || "Unspecified")}</p>
        <p>${escapeHtml(f.killer.why_it_kills || "")}</p>
        ${f.killer.evidence_needed_to_disprove ? `<p><strong>Evidence to disprove:</strong> ${escapeHtml(f.killer.evidence_needed_to_disprove)}</p>` : ""}
      </div>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VentureLens IC Memo - ${escapeHtml(report.idea.slice(0, 60))}</title>
<style>
  :root { --ink: #14161a; --muted: #50565e; --brand: #1b4d8e; --brand-soft: #e8eff9; --line: #deded7; --bg: #f7f7f5; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1.5rem; color: var(--ink); line-height: 1.55; background: #fff; font-variant-numeric: tabular-nums; }
  .brand { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid var(--brand); padding-bottom: 0.75rem; margin-bottom: 1.5rem; }
  .brand-id { display: flex; align-items: center; gap: 0.55rem; font-weight: 600; font-size: 0.95rem; letter-spacing: -0.02em; }
  .score { background: var(--brand-soft); color: var(--brand); padding: 0.3rem 0.7rem; border-radius: 6px; font-weight: 600; font-size: 0.85rem; }
  h1 { font-size: 1.65rem; letter-spacing: -0.03em; margin: 0 0 0.75rem; }
  h2 { font-size: 1rem; letter-spacing: -0.015em; margin: 1.6rem 0 0.6rem; border-bottom: 1px solid var(--line); padding-bottom: 0.3rem; }
  .meta { background: var(--bg); padding: 1rem 1.2rem; border-radius: 8px; margin: 0.75rem 0; }
  .risk { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 1rem 1.2rem; margin: 1rem 0; }
  .risk-label { font-size: 0.75rem; font-weight: 600; color: #991b1b; margin: 0 0 0.25rem; }
  .risk-title { font-weight: 600; font-size: 1.05rem; color: #7f1d1d; margin: 0 0 0.35rem; }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin: 0.75rem 0; }
  .kpis > div { background: var(--bg); border-radius: 8px; padding: 0.75rem 0.9rem; }
  .kpis span { display: block; font-size: 0.75rem; color: var(--muted); }
  .kpis strong { font-size: 1.05rem; }
  .formula { font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace; font-size: 0.8rem; background: var(--bg); padding: 0.75rem 0.9rem; border-radius: 8px; color: var(--ink); }
  table { width: 100%; border-collapse: collapse; margin: 0.5rem 0; font-size: 0.88rem; }
  th, td { text-align: left; padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { color: var(--muted); font-weight: 500; font-size: 0.8rem; }
  td.num { text-align: right; font-weight: 600; }
  .tag { display: inline-block; background: #e6f4ef; color: #065f46; padding: 0.1rem 0.45rem; border-radius: 4px; font-size: 0.76rem; margin-left: 0.35rem; }
  .muted { color: var(--muted); font-size: 0.88rem; }
  a { color: var(--brand); }
  @media print { body { margin: 0; padding: 0.4rem; } }
</style>
</head>
<body>
  <div class="brand">
    <div class="brand-id">
      <svg width="20" height="20" viewBox="0 0 256 256" fill="none" aria-hidden="true">
        <path fill="#14161A" d="M 78.87 40.9 A 100 100 0 0 1 177.13 40.9 L 128 126 Z"/>
        <path fill="#1B4D8E" d="M 57.94 56.65 A 100 100 0 1 0 198.06 56.65 L 128 178 Z"/>
      </svg>
      <span>VentureLens IC memo</span>
    </div>
    <div class="score">${escapeHtml(f.scoreStr)}</div>
  </div>
  <h1>${escapeHtml(report.title?.trim() || report.idea.slice(0, 72))}</h1>
  <div class="meta">
    <p><strong>Pitch:</strong> ${escapeHtml(report.idea)}</p>
    <p><strong>Context:</strong> ${escapeHtml(report.stage || "Unspecified")}, ${escapeHtml(report.business_model || "Unspecified")}, ${escapeHtml(report.target_market || "Target market unspecified")}</p>
    ${f.thesis ? `<p><strong>Executive verdict:</strong> ${escapeHtml(f.thesis)}</p>` : ""}
    ${f.plainEnglish ? `<p><strong>In plain English:</strong> ${escapeHtml(f.plainEnglish)}</p>` : ""}
  </div>
  ${assumptionItems ? `<h2>Key assumptions</h2><ul>${assumptionItems}</ul>` : ""}
  ${f.ds?.primary_constraint || f.ds?.constraint_explanation ? `<h2>Demand and supply balance</h2><div class="meta"><p><strong>Constraint:</strong> ${escapeHtml(f.ds.primary_constraint || "Unspecified")}</p><p>${escapeHtml(f.ds.constraint_explanation || "")}</p></div>` : ""}
  <h2>Unit economics snapshot</h2>
  <div class="kpis">
    <div><span>LTV : CAC</span><strong>${escapeHtml(String(f.sim.ltv_cac_ratio ?? "—"))}x</strong></div>
    <div><span>CAC payback</span><strong>${escapeHtml(String(f.sim.payback_months ?? "—"))} mo</strong></div>
    <div><span>Break-even users</span><strong>${escapeHtml(String(f.sim.breakeven_customers ?? "—"))}</strong></div>
  </div>
  ${subscoreRows ? `<h2>Viability breakdown</h2><table><tr><th>Dimension</th><th style="text-align:right">Score</th></tr>${subscoreRows}</table>` : ""}
  ${killerBlock}
  ${expItems ? `<h2>Validation playbook</h2><ol>${expItems}</ol>` : ""}
  ${marketBlock ? `<h2>Market sizing</h2>${marketBlock}` : ""}
  ${compRows ? `<h2>Direct competitors</h2><table><tr><th>Competitor</th><th>Strengths</th><th>Gaps</th></tr>${compRows}</table>` : ""}
  ${sourceItems ? `<h2>Search sources</h2><ul>${sourceItems}</ul>` : ""}
</body>
</html>`;
}
