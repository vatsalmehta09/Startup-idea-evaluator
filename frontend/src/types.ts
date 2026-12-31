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

export interface EvaluationMeta {
  depth?: "quick" | "deep" | string;
  cached_signals?: boolean;
  gemini_calls?: number;
  serpapi_calls?: number;
  prompt_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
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
  evaluation_meta?: EvaluationMeta;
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
  experimentStatuses?: Record<number, "pending" | "passed" | "failed">;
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

/** Compute the minimum monthly price yielding Month-12 cashflow neutrality and >= 3x LTV:CAC. */
export function solveTargetBreakEvenPrice(seed: UnitEconSeed): number {
  const churn = Math.max(0, Math.min(100, seed.monthly_churn_pct)) / 100;
  const margin = Math.max(0.1, Math.min(1, seed.gross_margin_pct / 100));
  const newCust = Math.max(1, Math.round(seed.new_customers_per_month));
  let active12 = 0;
  for (let m = 1; m <= 12; m++) {
    active12 = active12 * (1 - churn) + newCust;
  }
  const m12Price = (seed.monthly_burn + newCust * seed.cac) / Math.max(1, active12 * margin);
  const avgLife = churn > 0 ? 1 / churn : 36;
  const ltv3xPrice = seed.cac > 0 ? (3 * seed.cac) / (margin * avgLife) : 1;
  return Math.max(1, Math.ceil(Math.max(m12Price, ltv3xPrice)));
}
