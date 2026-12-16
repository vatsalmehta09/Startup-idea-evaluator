import type { HistoryEntry } from "@/types";

export const SAMPLE_ENTRY: HistoryEntry = {
  id: "sample-specimen",
  isSample: true,
  report: {
    title: "Same-day photo booking",
    idea: "Same-day freelance photographer booking marketplace for sub-2-hour urban events",
    stage: "MVP",
    business_model: "Marketplace",
    target_market: "US metro event hosts & boutique agencies",
    competitors: "Thumbtack, Fiverr, Snappr",
    extra_info: "Sub-2-hour dispatch radius with pre-vetted standby pros and flat hourly bundles",
    sources: [
      {
        title: "Snappr On-Demand Photography Pricing & Marketplace Benchmarks",
        link: "https://www.snappr.com/pricing",
      },
      {
        title: "Thumbtack Lead Fee Economics for Event Photographers",
        link: "https://www.thumbtack.com/p/photography-prices",
      },
    ],
    market_analysis: {
      idea_understanding: {
        plain_english_explanation:
          "An app that finds you a trusted photographer within 2 hours when your event is today and your usual photographer falls through. You pay one flat hourly price instead of collecting quotes.",
        value_proposition: "Guaranteed verified photographer on-site in under 2 hours at a known flat price.",
        revenue_logic:
          "Hosts pay a flat booking fee per session; the platform keeps ~22% and photographers pay $49/mo for priority standby dispatch.",
        key_assumptions: [
          "Launch is limited to one dense US metro before expanding",
          "Photographers will hold unpaid standby blocks in exchange for priority dispatch",
        ],
        what_it_does:
          "Matches event hosts needing last-minute shoots with nearby pre-vetted freelance photographers using real-time standby availability and flat hourly checkout.",
        problem_solved:
          "Eliminates multi-day quote-bidding delays and last-minute no-shows when an organizer needs verified coverage within 2 hours.",
        current_workaround:
          "Urgent Instagram DMs, agency phone trees, or submitting unconfirmed Thumbtack quote requests too slow for same-day shoots.",
        market_category: "Vertical Local Services Marketplace",
        sub_vertical: "On-demand Event & Commercial Photography",
        buyer_vs_user: "Buyer is the host, pop-up manager, or agency producer; end consumer is the guest/brand receiving edited galleries.",
        why_now:
          "Surge in short-lead brand pop-ups and creator activations paired with photographer fatigue toward pay-per-lead bidding directories.",
      },
      demand_dynamics: {
        demand_type: "Pull (acute last-minute urgency)",
        urgency: "High",
        frequency: "Quarterly per host; 2 to 6x/month for boutique event agencies",
        buying_triggers: [
          "Booked photographer cancels within 24 hours of event start",
          "Short-notice retail activation or VIP pop-up approved mid-week",
        ],
        willingness_to_pay_signal: "$180 to $320 per 2-hour rush session with zero quote back-and-forth",
        demand_evidence: [
          "Public on-demand photography rate cards price rush sessions at a premium",
          "Directory reviews repeatedly complain about slow quotes and last-minute no-shows",
        ],
        substitutes: ["Instagram DMs to known photographers", "Thumbtack quote requests", "Shooting on a phone"],
        acquisition_channels: [
          "High-intent local search (last-minute event photographer)",
          "Partnerships with co-working venues and pop-up hospitality spaces",
        ],
        demand_risks: [
          "Spiky weekend/evening booking concentration reduces weekday utilization",
          "One failed 15-minute match destroys repeat host trust permanently",
        ],
      },
      supply_dynamics: {
        fulfillment_mechanism: "Two-sided dispatch of calendar-verified freelance photographers holding standby blocks inside urban metro zones",
        supply_sources: [
          "Mid-tier event freelancers filling idle off-peak calendar gaps",
          "Commercial assistant photographers upgrading to lead gigs",
        ],
        supplier_incentives_or_cogs: "78% payout of flat booking fee plus $49/mo priority standby dispatch membership with zero unpaid lead bidding",
        capacity_and_bottlenecks: [
          "Neighborhood-level liquidity within 20-minute transit radius",
          "Turnaround reliability for same-evening preview stills",
        ],
        cold_start_requirement: "15 to 20 active verified standby pros per dense metro zone to clear >=80% match acceptance",
        leakage_or_dependency_risk: "Repeat agency hosts attempting off-platform WhatsApp bookings after a great first match",
      },
      demand_supply_balance: {
        primary_constraint: "Supply-constrained",
        constraint_explanation:
          "Demand arrives in tight geographic and <2-hour time windows; idle pros churn if standby payouts feel sparse, while unfilled host requests never return.",
        equilibrium_mechanism:
          "Concentrate launch inside one dense urban zip code until active standby pros reach >35% weekly utilization before expanding geo.",
        unit_throughput_metric: "15-minute confirmed dispatch acceptance rate (%) per zone",
      },
      market_summary: {
        market_size: {
          tam: "$2.4B",
          sam: "$310M",
          som: "$6M",
          method:
            "TAM: ~6M US event shoots/yr x $400 avg (estimated). SAM: urgent same-day share in top-20 metros ~13% (estimated). SOM: 2% of SAM in 3 metros by year 3 (estimated).",
          confidence: "Low",
        },
        market_maturity: "Developing",
        growth_potential: "High — fragmented supply makes real-time availability a defensible wedge.",
        market_trends: [
          "Shift from 48-hour RFQ lead forms to instant checkout with transparent hourly bundles",
          "Rising demand from creator pop-ups, micro-events, and local retail activations",
          "Photographer fatigue with pay-per-lead models where quote conversion is low",
        ],
      },
      competitors: {
        direct_competitors: [
          {
            name: "Snappr",
            strengths: "Standardized pricing and automated post-processing workflow",
            weaknesses: "Designed for scheduled multi-day advance shoots rather than <2h dispatch",
          },
          {
            name: "Thumbtack",
            strengths: "Strong organic SEO across US metro categories",
            weaknesses: "Slow multi-quote bidding and high lead fees for unbooked inquiries",
          },
        ],
        indirect_competitors: [
          { name: "Instagram DM referrals", threat_level: "Medium" },
          { name: "Fiverr local gigs", threat_level: "Low" },
        ],
        competitive_landscape: "Moderate fragmentation; incumbent directories monetize leads rather than guaranteed availability.",
      },
      customer_segments: {
        primary_segment: {
          description: "Urban event planners, brand activation managers, and last-minute hosts",
          size: "~420k recurring annual event buyers across top 20 US metros",
          pain_points: [
            "No-shows or last-minute photographer cancellations within 4 hours of event start",
            "Slow back-and-forth quote cycles without verified calendar availability",
          ],
          willingness_to_pay: "$180-$320 per 2-hour rush session",
        },
      },
      evidence_notes: {
        verified_from_search: [
          "Sample benchmark pricing anchored to public on-demand photography rate cards",
        ],
        estimated_by_model: [
          "Same-day cancellation incidence and standby supply utilization rate",
        ],
      },
    },
    financial_analysis: {
      unit_economics_seed: {
        monthly_price: 49,
        monthly_churn_pct: 4.0,
        cac: 90,
        gross_margin_pct: 82,
        monthly_burn: 3500,
        starting_cash: 60000,
        new_customers_per_month: 25,
      },
      revenue_projection: {
        revenue_model: "22% marketplace take-rate + $49/mo pro standby subscription",
        pricing_strategy: "Flat rush-window tier plus repeat organizer subscription",
      },
      scenarios: {
        bear: { year_1_revenue: 48000, key_driver: "Low metro fill rate (<55%)" },
        base: { year_1_revenue: 132000, key_driver: "78% rush fill rate in 2 pilot metros" },
        bull: { year_1_revenue: 265000, key_driver: "Corporate retainer repeat rate >35%" },
      },
      evidence_notes: [
        "Baseline figures are specimen estimates; adjust assumptions interactively in Unit Economics.",
      ],
    },
    advisor: {
      executive_summary: {
        overall_assessment: "Focused supply-side wedge: eliminating lead-bidding friction for urgent bookings creates real differentiation if metro liquidity clears 80%.",
        strategic_position: "Win one dense neighborhood cluster before expanding geographically.",
      },
      first_rejection_risk: {
        primary_killer: "Two-sided supply liquidity in <2h windows",
        why_it_kills: "If a host's first urgent request fails to match within 15 minutes, they default back to personal referrals and never return.",
        evidence_needed_to_disprove: "Achieve >=80% confirmed match rate across 25 pilot rush requests in one metro zone.",
      },
      validation_experiments: [
        {
          experiment: "Manual WhatsApp standby dispatch for 15 vetted photographers in 1 metro district",
          side_tested: "Supply",
          target_metric: "15-minute match acceptance rate",
          pass_threshold: ">= 80% across 20 live requests",
        },
        {
          experiment: "Pre-paid $49 rush-fee split test on landing page checkout",
          side_tested: "Demand",
          target_metric: "Paid intent conversion",
          pass_threshold: ">= 15% of qualified session inquiries",
        },
        {
          experiment: "Follow-up call with 10 agency producers on repeat monthly retainers",
          side_tested: "Both",
          target_metric: "Signed pilot LOIs",
          pass_threshold: "3+ recurring monthly accounts",
        },
      ],
      recommendations: {
        immediate_actions: [
          "Launch single-zip concierge dispatch before building native mobile apps",
          "Guarantee standby payouts only for verified 15-minute response SLAs",
        ],
        partnership_opportunities: [
          "Co-working event spaces and pop-up retail venues needing recurring coverage",
        ],
      },
      viability_assessment: {
        viability_score: 8.2,
        viability_label: "High",
        scoring_breakdown: {
          market_opportunity: 8.5,
          competitive_advantage: 8.0,
          demand_supply_fit: 7.9,
          financial_feasibility: 8.2,
          execution_risk: 7.5,
          market_timing: 8.8,
        },
      },
    },
    viability_score: 8.2,
    viability_label: "High",
  },
  chat: [],
};
