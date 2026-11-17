// ═══════════════════════════════════════════════════════════════
// SaaS Plan Definitions — which modules each subscription tier unlocks
//
// This is the source-of-truth for plan → module mapping. The values
// are seeded into the `plans` SQLite table on first boot, and the
// SaaS admin can override them at runtime via /saas-admin/plans.
//
// PRICING: You control prices 3 ways (in priority order):
//   1. Runtime DB override (SaaS admin edits via /api/saas-admin/plans)
//   2. Environment variables in .env (no code change needed):
//        PLAN_TRIAL_PRICE_CENTS=0
//        PLAN_TRIAL_DAYS=30
//        PLAN_TRIAL_MAX_STUDENTS=50
//        PLAN_PRO_PRICE_CENTS=4900       ($49/mo)
//        PLAN_PRO_MAX_STUDENTS=0         (0 = unlimited)
//        PLAN_PRO_MAX_USERS=10
//        PLAN_ENTERPRISE_PRICE_CENTS=14900  ($149/mo)
//        PLAN_ENTERPRISE_MAX_STUDENTS=0
//        PLAN_ENTERPRISE_MAX_USERS=50
//   3. Hardcoded defaults below (last resort)
//
// See docs/SUBSCRIPTION_ARCHITECTURE.md §9 for the full table.
// ═══════════════════════════════════════════════════════════════

import type { ModuleKey } from "./sms-store";

// ─── ALWAYS_ON modules ───
// Every plan gets these, regardless of tier. A school can always
// reach the dashboard and settings (to manage billing / logout).
export const ALWAYS_ON: ModuleKey[] = ["dashboard", "settings"];

// ─── Plan definitions ───
export type PlanTier = "trial" | "pro" | "enterprise";

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  description: string;
  priceMonthly: number; // in cents (e.g. 4900 = $49.00)
  trialDays: number; // 0 for paid plans, 30 for trial
  modules: ModuleKey[]; // modules this tier unlocks
  features: {
    multiCampus: boolean;
    advancedAI: boolean;
    customBranding: boolean;
    dataExport: boolean;
  };
  maxStudents: number; // 0 = unlimited
  maxUsers: number; // school admin users
}

// ─── Helper: read a number from env (with fallback) ───
function envNum(key: string, fallback: number): number {
  const v = process.env[key];
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

// ─── PLAN_DEFINITIONS — prices configurable via env vars ───
// Edit .env to change prices without touching code. The SaaS admin
// can also override at runtime via /api/saas-admin/plans (DB wins).
export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  trial: {
    tier: "trial",
    name: "Free Trial",
    description: "30-day full access to core modules — no credit card required",
    priceMonthly: envNum("PLAN_TRIAL_PRICE_CENTS", 0),
    trialDays: envNum("PLAN_TRIAL_DAYS", 30),
    modules: [
      "dashboard", "students", "teachers", "attendance", "fees", "settings",
    ],
    features: {
      multiCampus: false,
      advancedAI: false,
      customBranding: false,
      dataExport: false,
    },
    maxStudents: envNum("PLAN_TRIAL_MAX_STUDENTS", 50),
    maxUsers: envNum("PLAN_TRIAL_MAX_USERS", 1),
  },

  pro: {
    tier: "pro",
    name: "Pro",
    description: "All modules unlocked — for a single campus school",
    priceMonthly: envNum("PLAN_PRO_PRICE_CENTS", 4900),       // $49/mo default
    trialDays: 0,
    modules: [
      "dashboard", "students", "teachers", "staff", "classes", "timetable",
      "attendance", "salary", "fees", "defaulters", "results", "certificates",
      "reports", "analytics", "users", "settings", "ledger",
      "exam", "library", "transport", "hostel", "inventory", "events",
      "discipline", "alumni", "parent", "sms", "leave", "concession", "ai",
    ],
    features: {
      multiCampus: false,
      advancedAI: false,
      customBranding: true,
      dataExport: true,
    },
    maxStudents: envNum("PLAN_PRO_MAX_STUDENTS", 0),         // 0 = unlimited
    maxUsers: envNum("PLAN_PRO_MAX_USERS", 10),
  },

  enterprise: {
    tier: "enterprise",
    name: "Enterprise",
    description: "All modules + multi-campus + advanced AI — for school networks",
    priceMonthly: envNum("PLAN_ENTERPRISE_PRICE_CENTS", 14900), // $149/mo default
    trialDays: 0,
    modules: [
      "dashboard", "students", "teachers", "staff", "classes", "timetable",
      "attendance", "salary", "fees", "defaulters", "results", "certificates",
      "reports", "analytics", "users", "settings", "ledger",
      "exam", "library", "transport", "hostel", "inventory", "events",
      "discipline", "alumni", "parent", "sms", "leave", "concession", "ai",
    ],
    features: {
      multiCampus: true,
      advancedAI: true,
      customBranding: true,
      dataExport: true,
    },
    maxStudents: envNum("PLAN_ENTERPRISE_MAX_STUDENTS", 0),
    maxUsers: envNum("PLAN_ENTERPRISE_MAX_USERS", 50),
  },
};

// ─── Helper: get all modules a plan unlocks (including ALWAYS_ON) ───
export function getPlanModules(tier: PlanTier): Set<ModuleKey> {
  const def = PLAN_DEFINITIONS[tier];
  return new Set([...ALWAYS_ON, ...def.modules]);
}

// ─── Helper: check if a module is accessible for a plan ───
export function isModuleAccessible(tier: PlanTier, module: ModuleKey): boolean {
  return getPlanModules(tier).has(module);
}

// ─── Helper: trial expiry calculation ───
export function calculateTrialExpiry(createdAt: string): string {
  const created = new Date(createdAt);
  const trialDays = PLAN_DEFINITIONS.trial.trialDays;
  const expiry = new Date(created.getTime() + trialDays * 24 * 60 * 60 * 1000);
  return expiry.toISOString();
}

// ─── Helper: days remaining in trial (negative if expired) ───
export function daysRemainingInTrial(trialEndsAt: string): number {
  const now = new Date();
  const end = new Date(trialEndsAt);
  const diffMs = end.getTime() - now.getTime();
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

// ─── Helper: is trial expired? ───
export function isTrialExpired(trialEndsAt: string): boolean {
  return daysRemainingInTrial(trialEndsAt) <= 0;
}

// ─── Helper: format price for display ($49/mo, $0, or "Custom") ───
export function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  const dollars = cents / 100;
  return `$${dollars % 1 === 0 ? dollars : dollars.toFixed(2)}/mo`;
}
