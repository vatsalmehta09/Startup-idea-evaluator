export interface SourceLink {
  title?: string;
  link: string;
}

export interface ValidationExperiment {
  experiment?: string;
  side_tested?: string;
  target_metric?: string;
  pass_threshold?: string;
}

export interface IdeaUnderstanding {
  plain_english_explanation?: string;
  what_it_does?: string;
  problem_solved?: string;
  current_workaround?: string;
  value_proposition?: string;
  revenue_logic?: string;
  market_category?: string;
  sub_vertical?: string;
  buyer_vs_user?: string;
  why_now?: string;
  key_assumptions?: string[];
}

export interface DemandDynamics {
  demand_type?: string;
  urgency?: string;
  frequency?: string;
  buying_triggers?: string[];
  willingness_to_pay_signal?: string;
  demand_evidence?: string[];
  substitutes?: string[];
  acquisition_channels?: string[];
  demand_risks?: string[];
}

export interface SupplyDynamics {
  fulfillment_mechanism?: string;
  supply_sources?: string[];
  supplier_incentives_or_cogs?: string;
  capacity_and_bottlenecks?: string[];
  cold_start_requirement?: string;
  leakage_or_dependency_risk?: string;
}

export interface DemandSupplyBalance {
  primary_constraint?: string;
  constraint_explanation?: string;
  equilibrium_mechanism?: string;
  unit_throughput_metric?: string;
}

export interface MarketSize {
  tam?: string;
  sam?: string;
  som?: string;
  method?: string;
  confidence?: string;
}

export interface EvidenceNotes {
  verified_from_search?: unknown;
  estimated_by_model?: unknown;
}

export interface MarketAnalysis {
  idea_understanding?: IdeaUnderstanding;
  demand_dynamics?: DemandDynamics;
  supply_dynamics?: SupplyDynamics;
  demand_supply_balance?: DemandSupplyBalance;
  // Older saved runs store market_size as a plain string.
  market_summary?: { market_size?: MarketSize | string; [key: string]: unknown };
  evidence_notes?: EvidenceNotes;
  error?: string;
  [key: string]: unknown;
}

export interface FirstRejectionRisk {
  primary_killer?: string;
  why_it_kills?: string;
  evidence_needed_to_disprove?: string;
}

export interface EvaluationReport {
  title?: string;
  idea: string;
  stage?: string;
  business_model?: string;
  target_market?: string;
  competitors?: string;
  extra_info?: string;
  timestamp?: number;
  sources: SourceLink[];
  market_analysis: MarketAnalysis;
  financial_analysis: Record<string, unknown>;
  advisor: {
    executive_summary?: {
      venture_thesis?: string;
      [key: string]: unknown;
    };
    first_rejection_risk?: FirstRejectionRisk;
    validation_experiments?: ValidationExperiment[];
    risk_analysis?: Record<string, unknown>;
    strengths_weaknesses?: Record<string, unknown>;
    recommendations?: Record<string, unknown>;
    viability_assessment?: {
      viability_score?: number;
      viability_label?: string;
      scoring_breakdown?: Record<string, unknown>;
      key_success_factors?: string[];
      failure_risks?: string[];
    };
    next_steps?: Record<string, unknown>;
    market_positioning?: Record<string, unknown>;
    error?: string;
    summary?: string;
  };
  viability_score: number | null;
  viability_label: string | null;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface HistoryEntry {
  id: string;
  isSample?: boolean;
  report: EvaluationReport;
  chat: ChatTurn[];
}

export interface UnitEconSeed {
  monthly_price: number;
  monthly_churn_pct: number;
  cac: number;
  gross_margin_pct: number;
  monthly_burn: number;
  starting_cash: number;
  new_customers_per_month: number;
}

export interface UnitEconPoint {
  month: number;
  active_customers: number;
  mrr: number;
  net_cashflow: number;
  cash_balance: number;
}

export interface UnitEconResult {
  ltv: number;
  ltv_capped_36m: boolean;
  ltv_cac_ratio: number | null;
  payback_months: number | null;
  breakeven_customers: number | null;
  cashflow_positive_month: number | null;
  runway_months: number | null;
  series: UnitEconPoint[];
}

export function normalizeScore(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const scaled = num > 10 && num <= 100 ? num / 10 : num;
  return Math.round(Math.max(0, Math.min(10, scaled)) * 10) / 10;
}

function toNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const m = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    if (m) return Number(m[0]);
  }
  return fallback;
}

export function extractUnitEconomicsSeed(report: EvaluationReport): UnitEconSeed {
  const fin = (report.financial_analysis ?? {}) as Record<string, unknown>;
  const seed = (fin.unit_economics_seed ?? {}) as Record<string, unknown>;
  const breakeven = (fin.breakeven_analysis ?? {}) as Record<string, unknown>;
  const metrics = (breakeven.key_metrics ?? {}) as Record<string, unknown>;

  return {
    monthly_price: Math.max(1, Math.round(toNumber(seed.monthly_price, 29))),
    monthly_churn_pct: Math.max(0, Math.min(30, Math.round(toNumber(seed.monthly_churn_pct, 5) * 10) / 10)),
    cac: Math.max(0, Math.round(toNumber(seed.cac ?? metrics.customer_acquisition_cost, 60))),
    gross_margin_pct: Math.max(10, Math.min(100, Math.round(toNumber(seed.gross_margin_pct ?? metrics.gross_margin, 80)))),
    monthly_burn: Math.max(0, Math.round(toNumber(seed.monthly_burn, 4000))),
    starting_cash: Math.max(0, Math.round(toNumber(seed.starting_cash, 50000))),
    new_customers_per_month: Math.max(1, Math.round(toNumber(seed.new_customers_per_month, 20))),
  };
}

export function computeUnitEconomics(seed: UnitEconSeed, months = 24): UnitEconResult {
  const price = Math.max(0, seed.monthly_price);
  const churn = Math.max(0, Math.min(100, seed.monthly_churn_pct)) / 100;
  const cac = Math.max(0, seed.cac);
  const burn = Math.max(0, seed.monthly_burn);
  let cash = seed.starting_cash;
  const newCust = Math.max(0, Math.round(seed.new_customers_per_month));
  const margin = Math.max(0, Math.min(100, seed.gross_margin_pct)) / 100;

  const contrib = price * margin;
  const ltvCapped = churn === 0;
  const avgLife = churn > 0 ? 1 / churn : 36;
  const ltv = Math.round(contrib * avgLife * 100) / 100;
  const ltvCac = cac > 0 ? Math.round((ltv / cac) * 100) / 100 : null;
  const payback = contrib > 0 ? Math.round((cac / contrib) * 10) / 10 : null;
  const breakevenCustomers = contrib > 0 && burn > 0 ? Math.ceil(burn / contrib) : burn === 0 ? 0 : null;

  let active = 0;
  let cashflowPositiveMonth: number | null = null;
  let runwayMonths: number | null = null;
  const series: UnitEconPoint[] = [];

  for (let m = 1; m <= months; m++) {
    active = active * (1 - churn) + newCust;
    const mrr = active * price;
    const net = mrr * margin - burn - newCust * cac;
    cash += net;
    if (cashflowPositiveMonth === null && net >= 0) cashflowPositiveMonth = m;
    if (runwayMonths === null && seed.starting_cash > 0 && cash <= 0) runwayMonths = m;
    series.push({
      month: m,
      active_customers: Math.round(active * 10) / 10,
      mrr: Math.round(mrr),
      net_cashflow: Math.round(net),
      cash_balance: Math.round(cash),
    });
  }

  return {
    ltv,
    ltv_capped_36m: ltvCapped,
    ltv_cac_ratio: ltvCac,
    payback_months: payback,
    breakeven_customers: breakevenCustomers,
    cashflow_positive_month: cashflowPositiveMonth,
    runway_months: runwayMonths,
    series,
  };
}

export function buildMarkdownReport(report: EvaluationReport): string {
  const score = report.viability_score !== null ? `${report.viability_score}/10 (${report.viability_label ?? "Unlabeled"})` : "N/A";
  const parts = [
    "# Startup Idea Evaluation Report",
    `- **Idea:** ${report.idea}`,
    `- **Stage / Model:** ${report.stage || "Unspecified"} / ${report.business_model || "Unspecified"}`,
    `- **Target Market:** ${report.target_market || "Not specified"}`,
    `- **Viability Score:** ${score}`,
    "",
  ];
  if (report.advisor?.first_rejection_risk) {
    parts.push("## First Rejection Risk", "```json", JSON.stringify(report.advisor.first_rejection_risk, null, 2), "```", "");
  }
  if (report.advisor?.validation_experiments?.length) {
    parts.push("## Validation Experiments", "```json", JSON.stringify(report.advisor.validation_experiments, null, 2), "```", "");
  }
  parts.push(
    "## Market Analysis",
    "```json",
    JSON.stringify(report.market_analysis, null, 2),
    "```",
    "",
    "## Financial Analysis",
    "```json",
    JSON.stringify(report.financial_analysis, null, 2),
    "```",
    "",
    "## Strategic Advisory",
    "```json",
    JSON.stringify(report.advisor, null, 2),
    "```"
  );
  if (report.sources?.length) {
    parts.push("", "## Search Sources");
    for (const s of report.sources) parts.push(`- [${s.title || s.link}](${s.link})`);
  }
  return parts.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPrintableHtml(report: EvaluationReport): string {
  const score =
    report.viability_score !== null
      ? `${report.viability_score}/10 (${report.viability_label ?? "Unlabeled"})`
      : "N/A";
  const breakdown = report.advisor?.viability_assessment?.scoring_breakdown ?? {};
  const subscoreRows = Object.entries(breakdown)
    .map(
      ([k, v]) =>
        `<tr><td>${escapeHtml(k.replace(/_/g, " "))}</td><td>${escapeHtml(String(v))}/10</td></tr>`
    )
    .join("");
  const sourceItems = (report.sources ?? [])
    .map(
      (s) =>
        `<li><a href="${escapeHtml(s.link)}">${escapeHtml(s.title || s.link)}</a></li>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Startup Evaluation - ${escapeHtml(report.idea.slice(0, 60))}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 860px; margin: 2rem auto; padding: 0 1.25rem; color: #111; line-height: 1.5; }
  h1, h2 { border-bottom: 1px solid #e5e7eb; padding-bottom: 0.35rem; }
  .meta { background: #f8fafc; padding: 1rem; border-radius: 8px; border: 1px solid #e5e7eb; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th, td { text-align: left; padding: 0.45rem 0.6rem; border-bottom: 1px solid #e5e7eb; text-transform: capitalize; }
  pre { background: #f8fafc; padding: 0.85rem; border-radius: 6px; overflow-x: auto; font-size: 0.85rem; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <h1>Startup Idea Evaluation Report</h1>
  <div class="meta">
    <p><strong>Idea:</strong> ${escapeHtml(report.idea)}</p>
    <p><strong>Stage / Model:</strong> ${escapeHtml(report.stage || "Unspecified")} / ${escapeHtml(report.business_model || "Unspecified")}</p>
    <p><strong>Target Market:</strong> ${escapeHtml(report.target_market || "Not specified")}</p>
    <p><strong>Viability Score:</strong> ${escapeHtml(score)}</p>
  </div>
  ${subscoreRows ? `<h2>Score Breakdown</h2><table><tr><th>Dimension</th><th>Score</th></tr>${subscoreRows}</table>` : ""}
  <h2>First Rejection Risk</h2>
  <pre>${escapeHtml(JSON.stringify(report.advisor?.first_rejection_risk ?? {}, null, 2))}</pre>
  <h2>Validation Experiments</h2>
  <pre>${escapeHtml(JSON.stringify(report.advisor?.validation_experiments ?? [], null, 2))}</pre>
  <h2>Market Analysis</h2>
  <pre>${escapeHtml(JSON.stringify(report.market_analysis ?? {}, null, 2))}</pre>
  <h2>Financial Analysis</h2>
  <pre>${escapeHtml(JSON.stringify(report.financial_analysis ?? {}, null, 2))}</pre>
  <h2>Advisor Report</h2>
  <pre>${escapeHtml(JSON.stringify(report.advisor ?? {}, null, 2))}</pre>
  ${sourceItems ? `<h2>Search Sources</h2><ul>${sourceItems}</ul>` : ""}
</body>
</html>`;
}
