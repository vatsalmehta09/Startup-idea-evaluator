export interface PitchPreset {
  label: string;
  tag: string;
  idea: string;
  stage: string;
  businessModel: string;
  targetMarket: string;
  competitors: string;
  extraInfo: string;
}

export const STAGES = ["Idea", "MVP", "Early Revenue"] as const;
export const NOT_SURE = "Auto (let analyst decide)";
export const MODELS = [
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

export const PRESETS: PitchPreset[] = [
  {
    label: "Same-day photo marketplace",
    tag: "Marketplace",
    idea: "Same-day freelance photographer booking marketplace for sub-2-hour urban events",
    stage: "MVP",
    businessModel: "Marketplace",
    targetMarket: "US metro event hosts & boutique agencies",
    competitors: "Thumbtack, Fiverr, Snappr",
    extraInfo: "22% take-rate, pre-vetted standby pros, flat hourly bundles",
  },
  {
    label: "AI freight invoice auditor",
    tag: "B2B SaaS",
    idea: "AI freight and vendor invoice auditor that flags duplicate surcharges for mid-market distributors",
    stage: "Early Revenue",
    businessModel: "B2B SaaS",
    targetMarket: "US wholesale distributors doing $10M-$100M revenue",
    competitors: "Cass Information Systems, Trax, manual Excel audits",
    extraInfo: "Connects to NetSuite & QuickBooks; priced at $499/mo + 10% recovered savings",
  },
  {
    label: "Dietitian meal-planning SaaS",
    tag: "Vertical SaaS",
    idea: "HIPAA-ready clinical meal planning and grocery-sync workspace for independent dietitians",
    stage: "Idea",
    businessModel: "B2B SaaS",
    targetMarket: "Independent outpatient dietitians and wellness clinics",
    competitors: "Healthie, Practice Better, Eat This Much",
    extraInfo: "Automated allergy guardrails and local grocery availability matching",
  },
];
