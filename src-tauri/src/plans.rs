// ═══════════════════════════════════════════════════════════════
// SaaS Plan Definitions — Rust mirror of src/lib/plans.ts
//
// These are the DEFAULT values seeded into the `plans` SQLite table
// on first boot (INSERT OR IGNORE, same as the Next.js adapter).
// Env overrides (PLAN_*_PRICE_CENTS etc.) are read at seed time,
// exactly like the TypeScript version.
//
// NOTE: these are only SEED defaults. After seeding, the `plans`
// table is the runtime source of truth (editable by SaaS admin).
// ═══════════════════════════════════════════════════════════════

pub const ALWAYS_ON: &[&str] = &["dashboard", "settings"];

pub struct PlanDefinition {
    pub tier: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    // TS stores these as JS numbers (float64) — better-sqlite3 can bind
    // REAL values, so the Rust mirror must be f64 to stay byte-compatible
    // when a fractional value arrives via PATCH or PLAN_* env overrides.
    pub price_monthly: f64,
    pub trial_days: f64,
    pub modules: &'static [&'static str],
    pub multi_campus: bool,
    pub advanced_ai: bool,
    pub custom_branding: bool,
    pub data_export: bool,
    pub max_students: f64,
    pub max_users: f64,
}

/// Mirror of TS `envNum(key, fallback)`: `Number(v)` — finite and >= 0.
/// (Accepts floats and exponent notation like "1e3", same as JS Number.)
fn env_num(key: &str, fallback: f64) -> f64 {
    match std::env::var(key) {
        Ok(v) if !v.is_empty() => match v.trim().parse::<f64>() {
            Ok(n) if n.is_finite() && n >= 0.0 => n,
            _ => fallback,
        },
        _ => fallback,
    }
}

const ALL_MODULES: &[&str] = &[
    "dashboard", "students", "teachers", "staff", "classes", "timetable",
    "attendance", "salary", "fees", "defaulters", "results", "certificates",
    "reports", "analytics", "users", "settings", "ledger",
    "exam", "library", "transport", "hostel", "inventory", "events",
    "discipline", "alumni", "parent", "sms", "leave", "concession", "ai",
];

const TRIAL_MODULES: &[&str] = &[
    "dashboard", "students", "teachers", "attendance", "fees", "settings",
];

pub fn plan_definitions() -> Vec<PlanDefinition> {
    vec![
        PlanDefinition {
            tier: "trial",
            name: "Free Trial",
            description: "30-day full access to core modules — no credit card required",
            price_monthly: env_num("PLAN_TRIAL_PRICE_CENTS", 0.0),
            trial_days: env_num("PLAN_TRIAL_DAYS", 30.0),
            modules: TRIAL_MODULES,
            multi_campus: false,
            advanced_ai: false,
            custom_branding: false,
            data_export: false,
            max_students: env_num("PLAN_TRIAL_MAX_STUDENTS", 50.0),
            max_users: env_num("PLAN_TRIAL_MAX_USERS", 1.0),
        },
        PlanDefinition {
            tier: "pro",
            name: "Pro",
            description: "All modules unlocked — for a single campus school",
            price_monthly: env_num("PLAN_PRO_PRICE_CENTS", 4900.0), // $49/mo default
            trial_days: 0.0,
            modules: ALL_MODULES,
            multi_campus: false,
            advanced_ai: false,
            custom_branding: true,
            data_export: true,
            max_students: env_num("PLAN_PRO_MAX_STUDENTS", 0.0), // 0 = unlimited
            max_users: env_num("PLAN_PRO_MAX_USERS", 10.0),
        },
        PlanDefinition {
            tier: "enterprise",
            name: "Enterprise",
            description: "All modules + multi-campus + advanced AI — for school networks",
            price_monthly: env_num("PLAN_ENTERPRISE_PRICE_CENTS", 14900.0), // $149/mo default
            trial_days: 0.0,
            modules: ALL_MODULES,
            multi_campus: true,
            advanced_ai: true,
            custom_branding: true,
            data_export: true,
            max_students: env_num("PLAN_ENTERPRISE_MAX_STUDENTS", 0.0),
            max_users: env_num("PLAN_ENTERPRISE_MAX_USERS", 50.0),
        },
    ]
}

/// Mirror of TS `formatPrice(cents)`:
///   0     → "Free"
///   4900  → "$49/mo"
///   4950  → "$49.50/mo"
pub fn format_price(cents: f64) -> String {
    if cents == 0.0 {
        return "Free".to_string();
    }
    let dollars = cents / 100.0;
    // TS: `$${dollars % 1 === 0 ? dollars : dollars.toFixed(2)}/mo`
    if dollars.fract() == 0.0 {
        format!("${:.0}/mo", dollars)
    } else {
        format!("${:.2}/mo", dollars)
    }
}
