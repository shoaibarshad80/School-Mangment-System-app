# SaaS Subscription Architecture — School Management System

**Status:** Design proposal — ready to implement in ~7 commits.
**Scope:** Convert the current single-tenant Next.js 16 + SQLite (better-sqlite3) SMS into a multi-tenant SaaS with a 1-month free trial, plan-based feature gating, and a SaaS-owner admin panel.

---

## 1. Current State Recap

| Concern | Today |
|---|---|
| Framework | Next.js 16 (App Router), React 19, Zustand, Tailwind 4, shadcn/ui |
| Database | SQLite via `better-sqlite3`, file `school-data.db` (env: `SQLITE_DB_PATH`) |
| Data model | One table `app_state (key TEXT PK, value TEXT JSON, updated_at TEXT)`. Each Zustand collection (`students`, `teachers`, `feeCollections`, `moduleData`, …) is one JSON row. Sync API in `src/lib/sqlite-adapter.ts`. |
| Auth | **None.** Single user, single tenant. |
| Modules | 29 modules, `ALWAYS_ON_MODULES = ["dashboard","settings"]`, client-side `enabledModules: Record<ModuleKey, boolean>` toggle in Zustand store. |
| API | `GET/POST/DELETE /api/state`, `GET /api/state/health` |
| Prisma | `prisma/schema.prisma` exists but is **not used** by the live data path (raw `better-sqlite3` is). We will keep using raw SQL for consistency. |

**Key constraint:** The single `app_state` table is the *only* table today. Multi-tenancy must add a tenant dimension to it without rewriting every module.

---

## 2. Design Decisions (and why)

1. **Tenant isolation by `tenant_id` column on `app_state`.** Cheapest possible multi-tenancy given the JSON-blob-per-collection design. Every existing query gains a `WHERE tenant_id = ?` clause. No per-entity schema bloat.
2. **NextAuth v4 (already a dep) + JWT sessions.** JWT carries `{ sub, tenantId, role, planTier }`. Middleware reads JWT, enforces trial expiry + suspension. No server-side session store needed (SQLite is fine, but JWT is simpler to ship).
3. **Two separate NextAuth instances** — one for school users (`/api/auth/[...nextauth]`, cookie `edudesk_session`), one for SaaS admins (`/api/auth/saas-admin/[...nextauth]`, cookie `edudesk_saas_session`). Avoids cookie collision and keeps the blast radius small.
4. **Plan definitions live in DB (a `plans` table with a `modules` JSON column), seeded from code on boot.** SaaS owner can flip modules per plan from the UI without a deploy. Code is the source of truth for defaults only.
5. **Feature gating has two layers:**
   - *Server-enforced plan layer* (`planModules[module] === true`) — what the subscription unlocks.
   - *User toggle layer* (`enabledModules[module] === true`) — what the school admin turned on in Settings.
   - A module is visible/usable iff **both** are true AND the role permits it (existing role logic). This reuses the existing `enabledModules` Zustand field untouched.
6. **Trial is just a `subscription` row with `status='trial'` and `trial_ends_at = created_at + 30 days`.** No separate trial table. Expiry is computed from `trial_ends_at`; once past, `status` flips to `trial_expired` (lazy, on read — see §5.4).
7. **Payment is out of scope.** "Subscribe" today = SaaS admin manually sets plan to `pro`/`enterprise`. Stripe can slot in later behind `/api/billing/subscribe`.
8. **SaaS admin panel is a separate Next.js route group** `/saas-admin/*` with its own layout that enforces the saas-admin session. No mixing of school UI and SaaS UI.

---

## 3. Database Schema

All new tables are created idempotently via `CREATE TABLE IF NOT EXISTS`, appended to `schema.sql` and run by the existing adapter's auto-init block (see §7.1). Use raw SQL — Prisma is intentionally left out of the live path.

```sql
-- ═══════════════════════════════════════════════════════════════
-- v2 SCHEMA — Multi-tenant SaaS layer
-- Append to existing schema.sql. Idempotent.
-- ═══════════════════════════════════════════════════════════════

-- 3.1  Migrate app_state to multi-tenant.
-- SQLite can't ALTER PRIMARY KEY in place, so do the standard
-- "new table → copy → drop → rename" dance, guarded by a version
-- flag in app_meta so it only runs once.

CREATE TABLE IF NOT EXISTS app_state_v2 (
  tenant_id   TEXT NOT NULL,
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant_id, key)
);
CREATE INDEX IF NOT EXISTS idx_app_state_v2_updated
  ON app_state_v2(tenant_id, updated_at);

-- One-time migration (skipped if already done, recorded in app_meta)
-- Implemented in src/lib/migrations/001_app_state_multitenant.ts
-- (NOT in schema.sql itself — see §7.3 for the migration runner).

-- 3.2  Tenants  ── one row per school
CREATE TABLE IF NOT EXISTS tenants (
  id           TEXT PRIMARY KEY NOT NULL,          -- cuid / uuid
  name         TEXT NOT NULL,                        -- "Greenwood High"
  slug         TEXT NOT NULL UNIQUE,                 -- URL fragment, e.g. "greenwood"
  domain       TEXT,                                 -- optional custom domain
  status       TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active','suspended','deleted')),
  max_users    INTEGER NOT NULL DEFAULT 50,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);

-- 3.3  Plans  ── SaaS owner editable feature gates
--     `modules` is a JSON array of ModuleKey strings this plan unlocks.
--     `features` is a JSON object of boolean flags (multi_campus, advanced_ai, …).
CREATE TABLE IF NOT EXISTS plans (
  tier          TEXT PRIMARY KEY NOT NULL             -- 'trial' | 'pro' | 'enterprise'
                  CHECK (tier IN ('trial','pro','enterprise')),
  display_name  TEXT NOT NULL,                         -- "Pro"
  price_monthly INTEGER NOT NULL DEFAULT 0,            -- in cents
  trial_days    INTEGER NOT NULL DEFAULT 0,            -- 30 for trial, 0 for paid
  modules       TEXT NOT NULL DEFAULT '[]',            -- JSON: ["dashboard","students",...]
  features      TEXT NOT NULL DEFAULT '{}',            -- JSON: {"multi_campus":false,...}
  sort_order    INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3.4  Subscriptions  ── one row per tenant (current plan only)
CREATE TABLE IF NOT EXISTS subscriptions (
  id             TEXT PRIMARY KEY NOT NULL,
  tenant_id      TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_tier      TEXT NOT NULL REFERENCES plans(tier),
  status         TEXT NOT NULL DEFAULT 'trial'
                   CHECK (status IN ('trial','active','past_due','trial_expired','cancelled','suspended')),
  trial_starts_at TEXT,                                -- ISO datetime
  trial_ends_at   TEXT,                                -- ISO datetime (NULL for non-trial)
  period_starts_at TEXT,                              -- paid plan period start
  period_ends_at   TEXT,                              -- paid plan period end (NULL = lifetime)
  seats          INTEGER NOT NULL DEFAULT 1,
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant ON subscriptions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

-- 3.5  Users  ── school-side users (admin/accountant/teacher/etc.)
--     `role` here is the existing SMS role from sms-data.ts.
--     Passwords are bcrypt-hashed (10 rounds).
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY NOT NULL,
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin'
                  CHECK (role IN ('admin','accountant','teacher','staff','parent','student')),
  is_active     INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tenant_id, email)
);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 3.6  SaaS admins  ── platform-level operators (separate from school users)
CREATE TABLE IF NOT EXISTS saas_admins (
  id            TEXT PRIMARY KEY NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'owner'
                  CHECK (role IN ('owner','support','billing')),
  is_active     INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3.7  Audit log  ── SaaS admin actions (plan changes, suspensions, trial extensions)
CREATE TABLE IF NOT EXISTS saas_audit_log (
  id            TEXT PRIMARY KEY NOT NULL,
  actor_id      TEXT NOT NULL REFERENCES saas_admins(id),
  actor_email   TEXT NOT NULL,
  tenant_id     TEXT REFERENCES tenants(id),
  action        TEXT NOT NULL,                        -- 'plan.change','trial.extend','tenant.suspend', ...
  payload       TEXT NOT NULL DEFAULT '{}',           -- JSON
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON saas_audit_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON saas_audit_log(created_at);

-- 3.8  Schema version bump
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '2');
```

### Why no `campuses` table yet?
Enterprise multi-campus support is listed in the spec, but the existing 29 modules are single-campus. Adding a `campuses` table now would be speculative. §8 (Future work) calls it out; the schema above already has `features.multi_campus` so flipping it on later requires no migration.

---

## 4. Authentication & Tenant Context

### 4.1 Two NextAuth configs

| Provider instance | Route | Cookie | Backed by | Used by |
|---|---|---|---|---|
| School auth | `/api/auth/[...nextauth]` | `edudesk_session` | `users` table | School admin, accountant, teacher… |
| SaaS admin auth | `/api/auth/saas-admin/[...nextauth]` | `edudesk_saas_session` | `saas_admins` table | SaaS owner/support |

Both use the **JWT strategy** (no DB session table — keeps schema lean). JWT callback injects `tenantId`, `role`, `planTier` into the token. Session callback exposes them to the client.

### 4.2 School login flow

```
1. User visits /login (public route).
2. Submits email + password → POST /api/auth/callback/credentials.
3. NextAuth Credentials provider runs:
     a. SELECT * FROM users WHERE email=? AND is_active=1
     b. bcrypt.compare(password, password_hash)
     c. JOIN tenants → ensure tenant.status='active'
     d. JOIN subscriptions → ensure subscription.status IN ('trial','active')
        (if 'trial_expired' or 'suspended' → refuse login, surface error)
     e. Return { id, tenantId, role, name }
4. JWT issued with { sub, tenantId, role, planTier }.
5. Client redirected to / (dashboard).
6. Subsequent /api/state calls include JWT; server extracts tenantId, scopes queries.
```

### 4.3 SaaS admin login flow

```
1. User visits /saas-admin/login.
2. Submits email + password → POST /api/auth/callback/credentials (saas-admin provider).
3. SELECT * FROM saas_admins WHERE email=? AND is_active=1; bcrypt check.
4. JWT issued with { sub, role: 'owner'|'support'|'billing', saasAdmin: true }.
5. Redirected to /saas-admin (tenants dashboard).
```

### 4.4 Tenant context propagation

A single helper, `getTenantContext()` (in `src/lib/auth/server.ts`), is called at the top of every tenant-scoped API route and React server component:

```ts
// src/lib/auth/server.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/nextauth";

export async function getTenantContext() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  return {
    userId: session.user.id,
    tenantId: session.user.tenantId,
    role: session.user.role,
    planTier: session.user.planTier,
  };
}
```

The tenant-scoped DB adapter (`src/lib/db-tenant.ts`, see §5.5) takes `tenantId` as a parameter — never reads it from a global. This forces every call site to be explicit.

### 4.5 Middleware — `src/middleware.ts`

```ts
// Pseudocode — actual file in §7
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // (a) SaaS admin routes — separate cookie
  if (pathname.startsWith("/saas-admin")) {
    const saasToken = await getToken({ req, secret: process.env.NEXTAUTH_SECRET,
                                       cookieName: "edudesk_saas_session" });
    if (!saasToken && pathname !== "/saas-admin/login")
      return NextResponse.redirect(new URL("/saas-admin/login", req.url));
    return NextResponse.next();
  }

  // (b) Public routes — login, signup, billing/expired, marketing pages
  if (PUBLIC_PATHS.some(p => pathname.startsWith(p)))
    return NextResponse.next();

  // (c) School routes — require school session + active subscription
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  if (!token) return NextResponse.redirect(new URL("/login", req.url));

  const status = token.subscriptionStatus as string;  // see §5.4 — refreshed lazily
  if (status === "trial_expired") return NextResponse.redirect(new URL("/billing/expired", req.url));
  if (status === "suspended")     return NextResponse.redirect(new URL("/billing/suspended", req.url));

  return NextResponse.next();
}
```

The middleware reads `subscriptionStatus` from the JWT, which is **refreshed on each login** and also via a background refresh (§5.4). This avoids a DB hit per request.

---

## 5. Subscription & Trial Logic

### 5.1 Plan definitions (seeded on boot)

```ts
// src/lib/plans.ts
export type PlanTier = "trial" | "pro" | "enterprise";
export type ModuleKey =
  | "dashboard" | "students" | "teachers" | "staff" | "classes" | "timetable"
  | "attendance" | "salary" | "fees" | "defaulters" | "results" | "certificates"
  | "reports" | "analytics" | "users" | "settings" | "ledger"
  | "exam" | "library" | "transport" | "hostel" | "inventory" | "events"
  | "discipline" | "alumni" | "parent" | "sms" | "leave" | "concession" | "ai";

export const ALL_MODULES: ModuleKey[] = [ /* 29 entries — copy from sms-store.ts */ ];

export const ALWAYS_ON_MODULES: ModuleKey[] = ["dashboard", "settings"];

// Defaults — SaaS admin can override at runtime via /saas-admin/plans.
// These run on server boot to seed the `plans` table (INSERT OR IGNORE).
export const PLAN_DEFAULTS: Record<PlanTier, {
  displayName: string;
  priceMonthly: number;     // cents
  trialDays: number;
  modules: ModuleKey[];
  features: Record<string, boolean>;
  sortOrder: number;
}> = {
  trial: {
    displayName: "Free Trial",
    priceMonthly: 0,
    trialDays: 30,
    modules: ["dashboard", "students", "teachers", "attendance", "fees", "settings"],
    features: { multi_campus: false, advanced_ai: false },
    sortOrder: 0,
  },
  pro: {
    displayName: "Pro",
    priceMonthly: 4900,     // $49/mo
    trialDays: 0,
    modules: ALL_MODULES,
    features: { multi_campus: false, advanced_ai: false },
    sortOrder: 1,
  },
  enterprise: {
    displayName: "Enterprise",
    priceMonthly: 14900,    // $149/mo
    trialDays: 0,
    modules: ALL_MODULES,
    features: { multi_campus: true, advanced_ai: true },
    sortOrder: 2,
  },
};
```

### 5.2 Trial creation

When a new school signs up (`POST /api/signup`):

```ts
const tenantId = cuid();
const userId   = cuid();
const trialEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

// 1. Insert tenant
db.prepare(`INSERT INTO tenants (id, name, slug, status) VALUES (?, ?, ?, 'active')`)
  .run(tenantId, name, slug);

// 2. Insert subscription (trial)
db.prepare(`INSERT INTO subscriptions
  (id, tenant_id, plan_tier, status, trial_starts_at, trial_ends_at, seats)
  VALUES (?, ?, 'trial', 'trial', ?, ?, 1)`)
  .run(cuid(), tenantId, new Date().toISOString(), trialEnd);

// 3. Insert first user (school admin)
db.prepare(`INSERT INTO users (id, tenant_id, email, password_hash, name, role)
  VALUES (?, ?, ?, ?, ?, 'admin')`)
  .run(userId, tenantId, email, bcrypt.hashSync(password, 10), name);

// 4. Seed plan-modules row (in case SaaS admin later edits 'trial' plan)
seedPlansIfMissing();
```

### 5.3 Trial expiry check (`src/lib/subscription/check.ts`)

```ts
export type SubState =
  | { status: "trial"; endsAt: string; daysLeft: number }
  | { status: "active"; endsAt: string | null }
  | { status: "trial_expired"; endedAt: string }
  | { status: "suspended" }
  | { status: "past_due" };

export function evaluateSubscription(row: SubscriptionRow): SubState {
  const now = Date.now();

  // SaaS admin forced suspension always wins
  if (row.status === "suspended") return { status: "suspended" };

  // Trial branch
  if (row.status === "trial") {
    const endsAtMs = new Date(row.trial_ends_at!).getTime();
    if (now >= endsAtMs) {
      // Lazy flip to expired — caller (a cron-ish endpoint, or login) should persist this.
      return { status: "trial_expired", endedAt: row.trial_ends_at! };
    }
    return {
      status: "trial",
      endsAt: row.trial_ends_at!,
      daysLeft: Math.ceil((endsAtMs - now) / (24 * 60 * 60 * 1000)),
    };
  }

  // Paid plan
  if (row.status === "active") {
    if (row.period_ends_at && now >= new Date(row.period_ends_at).getTime())
      return { status: "past_due" };
    return { status: "active", endsAt: row.period_ends_at };
  }

  return { status: "past_due" };
}
```

### 5.4 Where the lazy expiry flip happens

Two places persist the `status` flip from `trial` → `trial_expired`:

1. **On login** — the Credentials provider calls `evaluateSubscription()` and, if expired, updates the row before issuing the JWT (with `subscriptionStatus: "trial_expired"`).
2. **On a 6-hour background sweep** — `src/app/api/cron/sweep-trials/route.ts` (called by an external cron / Caddy healthcheck / Vercel Cron) iterates `WHERE status='trial' AND trial_ends_at < datetime('now')` and flips them. Writes audit log entries.

This dual approach means trial expiry is enforced even if a school never logs in again, and the JWT stays accurate without per-request DB hits.

### 5.5 Feature gating — server-side

```ts
// src/lib/subscription/gating.ts
export async function getAccessibleModules(tenantId: string): Promise<Set<ModuleKey>> {
  // 1. Resolve tenant's current plan tier from subscriptions table.
  // 2. SELECT modules FROM plans WHERE tier = ?
  // 3. Parse JSON → Set<ModuleKey>.
  // ALWAYS_ON modules are unioned in for safety.
  const planModules = new Set<ModuleKey>(JSON.parse(plan.modulesJson));
  ALWAYS_ON_MODULES.forEach(m => planModules.add(m));
  return planModules;
}

export async function assertModuleAccess(tenantId: string, module: ModuleKey) {
  const allowed = await getAccessibleModules(tenantId);
  if (!allowed.has(module)) {
    throw new HttpError(403, "MODULE_NOT_IN_PLAN", `Your plan does not include '${module}'.`);
  }
}
```

Every module-scoped API route calls `assertModuleAccess(tenantId, module)` before touching data. The client UI also gates display (§5.6) but the server is the source of truth.

### 5.6 Feature gating — client-side

The existing Zustand store already has `enabledModules: Record<ModuleKey, boolean>` (school admin's toggle). We add one new field:

```ts
// Add to AppState in src/lib/sms-store.ts
planModules: Record<ModuleKey, boolean>;   // server-fetched, from /api/tenant/me
```

The Sidebar visibility check becomes:

```ts
// Sidebar.tsx — replace the existing filter
const visibleItems = NAV_ITEMS.filter(item => {
  if (!planModules[item.key])   return false;        // ← NEW: plan gate
  if (!enabledModules[item.key] && !ALWAYS_ON_MODULES.includes(item.key)) return false; // user toggle
  if (role === "admin") return true;
  if (role === "accountant") return ACCOUNTANT_ALLOWED.includes(item.key);
  if (role === "teacher") return TEACHER_ALLOWED.includes(item.key);
  return true;
});
```

`page.tsx`'s `renderModule()` also checks `planModules[activeModule]` — if disabled by plan, render an **"Upgrade to unlock"** CTA panel (different from the existing "Module Disabled" panel — links to `/billing`).

---

## 6. SaaS Admin Panel — Route Structure

```
/saas-admin                                → redirect to /saas-admin/tenants
/saas-admin/login                          → SaaS admin login form (public)
/saas-admin/tenants                        → paginated table of all tenants
                                             filters: status, plan_tier, search
                                             columns: name, slug, plan, status,
                                                      trial_ends_at / period_ends_at,
                                                      user count, actions
/saas-admin/tenants/[id]                   → tenant detail
                                             - subscription status card
                                             - "Extend trial by N days" button
                                             - "Change plan" dropdown (trial/pro/enterprise)
                                             - "Suspend"/"Reactivate" toggle
                                             - "Impersonate" link (sets a flag in JWT,
                                               logs in as that tenant's first admin —
                                               audit-logged)
                                             - users list under this tenant
                                             - audit log entries for this tenant
/saas-admin/plans                          → plan editor (3 rows: trial/pro/enterprise)
                                             - edit display_name, price_monthly
                                             - toggle modules per plan (checkbox grid
                                               of 29 modules)
                                             - toggle features (multi_campus, advanced_ai)
                                             - changes write to `plans` table, take effect
                                               immediately for all tenants on that tier
/saas-admin/audit                          → global audit log (filterable by action, tenant)
/saas-admin/settings                       → saas_admins CRUD (owner-only)
```

### Layout & guard

`src/app/saas-admin/layout.tsx` is a **server component** that:

1. Calls `getServerSession(saasAuthOptions)`.
2. If no session → `redirect("/saas-admin/login")`.
3. Renders the admin shell (sidebar with the routes above) + `{children}`.

This means every page under `/saas-admin/*` is guarded with zero per-page boilerplate.

---

## 7. File Structure (new files to create)

```
src/
├── middleware.ts                                  ★ NEW — §4.5
├── app/
│   ├── login/page.tsx                             ★ NEW — school login UI
│   ├── signup/page.tsx                            ★ NEW — school self-signup (creates trial)
│   ├── billing/
│   │   ├── page.tsx                               ★ NEW — current plan + upgrade CTA
│   │   ├── expired/page.tsx                       ★ NEW — "Trial expired" lock screen
│   │   └── suspended/page.tsx                     ★ NEW — "Account suspended" screen
│   ├── saas-admin/
│   │   ├── layout.tsx                             ★ NEW — guards all /saas-admin/*
│   │   ├── login/page.tsx                         ★ NEW
│   │   ├── tenants/page.tsx                       ★ NEW
│   │   ├── tenants/[id]/page.tsx                  ★ NEW
│   │   ├── plans/page.tsx                         ★ NEW
│   │   ├── audit/page.tsx                         ★ NEW
│   │   └── settings/page.tsx                      ★ NEW
│   └── api/
│       ├── auth/
│       │   └── [...nextauth]/route.ts             ★ NEW — NextAuth (school)
│       ├── auth/saas-admin/
│       │   └── [...nextauth]/route.ts              ★ NEW — NextAuth (saas)
│       ├── signup/route.ts                        ★ NEW — create tenant + trial + admin user
│       ├── tenant/me/route.ts                     ★ NEW — GET current tenant + plan + modules
│       ├── billing/subscribe/route.ts             ★ NEW — POST upgrade intent (manual approve)
│       ├── cron/sweep-trials/route.ts              ★ NEW — GET flips expired trials
│       ├── saas-admin/
│       │   ├── tenants/route.ts                   ★ NEW — GET list, POST create
│       │   ├── tenants/[id]/route.ts              ★ NEW — GET, PATCH (plan/suspend/extend)
│       │   ├── plans/route.ts                     ★ NEW — GET, PATCH (edit module lists)
│       │   └── audit/route.ts                     ★ NEW — GET audit log
│       └── state/route.ts                         ✎ EDIT — add tenant_id scoping from JWT
│
├── lib/
│   ├── auth/
│   │   ├── nextauth.ts                            ★ NEW — authOptions (school)
│   │   ├── nextauth-saas.ts                       ★ NEW — authOptions (saas)
│   │   ├── server.ts                              ★ NEW — getTenantContext(), requireSaasAdmin()
│   │   └── password.ts                            ★ NEW — bcrypt hash/compare helpers
│   ├── subscription/
│   │   ├── check.ts                               ★ NEW — evaluateSubscription()
│   │   ├── gating.ts                              ★ NEW — getAccessibleModules(), assertModuleAccess()
│   │   └── repo.ts                                ★ NEW — getSubscriptionForTenant(), extendTrial(), changePlan(), suspend()
│   ├── plans.ts                                   ★ NEW — PLAN_DEFAULTS, ALL_MODULES, ALWAYS_ON_MODULES (moved from sms-store.ts)
│   ├── db-tenant.ts                               ★ NEW — tenant-scoped saveState/loadState/loadAllState (takes tenantId)
│   ├── migrations/
│   │   ├── run.ts                                 ★ NEW — idempotent migration runner
│   │   └── 001_app_state_multitenant.ts           ★ NEW — migrates app_state → app_state_v2
│   └── sqlite-adapter.ts                           ✎ EDIT — expose raw `db` handle for tenant-scoped adapter
│
├── components/
│   ├── sms/
│   │   ├── Sidebar.tsx                            ✎ EDIT — add planModules gate
│   │   ├── Topbar.tsx                             ✎ EDIT — show trial-days-left badge
│   │   └── ModuleLocked.tsx                       ★ NEW — "Upgrade to unlock" panel
│   └── saas-admin/
│       ├── TenantTable.tsx                        ★ NEW
│       ├── TenantDetail.tsx                       ★ NEW
│       ├── PlanEditor.tsx                         ★ NEW
│       └── AuditLog.tsx                           ★ NEW
│
└── schema.sql                                     ✎ EDIT — append v2 schema (§3)
```

★ = new file, ✎ = edited existing file.

### 7.1 Auto-init: extend the existing adapter

`src/lib/sqlite-adapter.ts` already runs `CREATE TABLE IF NOT EXISTS` on first connection. We extend that block to also create the v2 tables from §3, and call `runMigrations(db)` immediately after (which performs the `app_state → app_state_v2` one-time copy). This preserves the zero-config boot behavior the codebase already has.

### 7.2 Migration runner (idempotent)

```ts
// src/lib/migrations/run.ts (sketch)
const MIGRATIONS = [
  { id: "001_app_state_multitenant", run: require("./001_app_state_multitenant").up },
];

export function runMigrations(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  for (const m of MIGRATIONS) {
    const done = db.prepare(`SELECT 1 FROM _migrations WHERE id=?`).get(m.id);
    if (done) continue;
    m.run(db);
    db.prepare(`INSERT INTO _migrations (id) VALUES (?)`).run(m.id);
  }
}
```

### 7.3 The `001_app_state_multitenant` migration

```ts
export function up(db: Database.Database) {
  // 1. app_state_v2 already exists (created by schema.sql / auto-init).
  // 2. If old app_state has rows, copy them into the (single) default tenant.
  const legacy = db.prepare(`SELECT COUNT(*) AS c FROM app_state`).get() as { c: number };
  if (legacy.c === 0) return;

  // Pick the default tenant — create one named "default" if missing.
  // (In production, the very first signup creates a real tenant and we
  //  can migrate legacy data into it; for dev we just use "default".)
  let defaultTenant = db.prepare(
    `SELECT id FROM tenants WHERE slug='default'`
  ).get() as { id: string } | undefined;
  if (!defaultTenant) {
    const id = cuid();
    db.prepare(`INSERT INTO tenants (id, name, slug, status) VALUES (?, 'Default', 'default', 'active')`).run(id);
    defaultTenant = { id };
  }

  db.prepare(`INSERT OR IGNORE INTO app_state_v2 (tenant_id, key, value, updated_at)
              SELECT ?, key, value, updated_at FROM app_state`).run(defaultTenant.id);

  // NOTE: We do NOT drop app_state here. Keep it as a backup for one release,
  // then add a 002 migration that drops it. Safer rollback.
}
```

---

## 8. API Route Reference

### 8.1 School-side APIs

| Method | Route | Purpose | Auth |
|---|---|---|---|
| POST | `/api/signup` | Create tenant + admin user + 30-day trial subscription. Body: `{ name, slug, email, password, schoolName }`. | Public |
| POST | `/api/auth/callback/credentials` | NextAuth login (school). | Public |
| POST | `/api/auth/signout` | Logout. | School session |
| GET | `/api/tenant/me` | Returns `{ tenant, subscription, plan, accessibleModules, daysLeft }`. | School session |
| GET | `/api/state` | Existing — now tenant-scoped via JWT. | School session |
| POST | `/api/state` | Existing — now tenant-scoped. | School session |
| DELETE | `/api/state` | Existing — now tenant-scoped (deletes only this tenant's keys). | School session |
| GET | `/api/state/health` | Existing — unchanged. | Public |
| POST | `/api/billing/subscribe` | Body: `{ planTier: "pro" \| "enterprise" }`. Creates a `subscription_change_request` row (audit-logged) — SaaS admin approves & flips plan manually for now. Returns 202. | School session |

### 8.2 SaaS-admin APIs

All require a valid `edudesk_saas_session`.

| Method | Route | Purpose | Role |
|---|---|---|---|
| GET | `/api/auth/saas-admin/[...nextauth]` | NextAuth handlers. | — |
| GET | `/api/saas-admin/tenants` | List tenants. Query: `?status=&plan=&q=&page=`. | any |
| POST | `/api/saas-admin/tenants` | Create tenant manually (rarely used; signup is the usual path). | owner |
| GET | `/api/saas-admin/tenants/[id]` | Tenant detail incl. subscription, users, audit entries. | any |
| PATCH | `/api/saas-admin/tenants/[id]` | Body: any of `{ status, planTier, trialExtendDays, maxUsers, notes }`. One endpoint, multiple actions — writes audit log. | owner (support can only `trialExtendDays`) |
| GET | `/api/saas-admin/plans` | Returns 3 plan rows with parsed `modules`/`features`. | any |
| PATCH | `/api/saas-admin/plans/[tier]` | Edit plan: `{ displayName, priceMonthly, modules, features }`. | owner |
| GET | `/api/saas-admin/audit` | Query: `?tenantId=&action=&from=&to=`. | any |
| GET | `/api/cron/sweep-trials` | Cron job. Flips expired trials → `trial_expired`. Protected by `CRON_SECRET` header. | — |

### 8.3 PATCH /api/saas-admin/tenants/[id] action map

| Body field | Effect | Audit action |
|---|---|---|
| `{ status: "suspended" }` | Suspend tenant — all logins blocked, middleware redirects to `/billing/suspended`. | `tenant.suspend` |
| `{ status: "active" }` | Reactivate. | `tenant.reactivate` |
| `{ planTier: "pro" }` | Change plan. Closes trial if active, sets status `active`, `period_starts_at=now`, `period_ends_at=now+30d`. | `plan.change` |
| `{ trialExtendDays: 7 }` | Adds N days to `trial_ends_at`. Only valid if current `status='trial'`. | `trial.extend` |
| `{ maxUsers: 100 }` | Update seat cap. | `tenant.update_max_users` |

Every PATCH writes a row to `saas_audit_log` with the full before/after diff in `payload`.

---

## 9. Plan Definitions (which modules per tier)

| Tier | Modules unlocked | Extra features | Price |
|---|---|---|---|
| **Free Trial** | `dashboard`, `students`, `teachers`, `attendance`, `fees`, `settings` (6 modules) — basic operations only | none | $0 for 30 days |
| **Pro** | All 29 modules | none | $49/mo per school |
| **Enterprise** | All 29 modules | `multi_campus: true`, `advanced_ai: true` | $149/mo per school |

Notes:
- `ALWAYS_ON_MODULES = ["dashboard", "settings"]` are forced on for every tier (a school can always reach settings to manage billing).
- The SaaS admin can override these lists at runtime from `/saas-admin/plans` — the `plans.modules` JSON column is read on every `getAccessibleModules()` call (with a 60-second in-process cache to avoid hammering SQLite).
- When a school's plan is downgraded (e.g., pro → trial), the now-locked modules' data is **not** deleted — it stays in `app_state_v2` under that tenant_id, just inaccessible from the UI. If they upgrade again, it reappears. (Spec'd in §8 future work as "data retention policy".)

---

## 10. Implementation Order (commit-by-commit)

Each commit is independently shippable and ends with the app in a working state.

### Commit 1 — Schema & migrations
**Files:** `schema.sql` (edit), `src/lib/sqlite-adapter.ts` (edit), `src/lib/migrations/run.ts`, `src/lib/migrations/001_app_state_multitenant.ts`, `src/lib/plans.ts`.
**Done when:** App boots, v2 tables exist, legacy `app_state` rows copied to `app_state_v2` under a `default` tenant, `plans` table seeded with 3 rows. Existing `/api/state` still works against the old `app_state` (read path unchanged — we'll switch it in Commit 3).

### Commit 2 — Auth (school + SaaS admin)
**Files:** `src/lib/auth/nextauth.ts`, `src/lib/auth/nextauth-saas.ts`, `src/lib/auth/password.ts`, `src/lib/auth/server.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/app/api/auth/saas-admin/[...nextauth]/route.ts`, `src/app/login/page.tsx`, `src/app/saas-admin/login/page.tsx`, `src/middleware.ts`.
**Done when:** School admin can log in (seed one user via a script). SaaS admin can log in. Unauthenticated requests to `/` redirect to `/login`. Middleware enforces public-path whitelist.
**Seed:** `scripts/seed-saas-admin.js` — creates one `saas_admins` row (email from env, password from env) and one demo tenant + user for testing.

### Commit 3 — Tenant-scoped data + `/api/tenant/me`
**Files:** `src/lib/db-tenant.ts`, `src/lib/subscription/check.ts`, `src/lib/subscription/repo.ts`, `src/app/api/state/route.ts` (edit), `src/app/api/tenant/me/route.ts`.
**Done when:** `/api/state` GET/POST/DELETE are tenant-scoped via JWT — two different schools see two different datasets. `/api/tenant/me` returns the full subscription + accessible-modules payload.

### Commit 4 — Signup + trial creation + lock screens
**Files:** `src/app/signup/page.tsx`, `src/app/api/signup/route.ts`, `src/app/billing/page.tsx`, `src/app/billing/expired/page.tsx`, `src/app/billing/suspended/page.tsx`, `src/app/api/billing/subscribe/route.ts`.
**Done when:** A new school can self-sign-up → gets a 30-day trial → can log in → sees Pro modules locked behind an "Upgrade" CTA. Middleware redirects expired trials to `/billing/expired`.

### Commit 5 — Feature gating wired into the UI
**Files:** `src/lib/sms-store.ts` (edit — add `planModules` field), `src/components/sms/Sidebar.tsx` (edit), `src/components/sms/Topbar.tsx` (edit — trial-days-left badge), `src/components/sms/ModuleLocked.tsx`, `src/app/page.tsx` (edit — render ModuleLocked when plan denies access), `src/lib/subscription/gating.ts`.
**Done when:** Trial users see only the 6 trial modules in the sidebar; locked modules render the upgrade CTA; Pro users see all 29; trial-days-left badge shows in topbar.

### Commit 6 — SaaS admin panel
**Files:** everything under `src/app/saas-admin/*` (except login, done in Commit 2) and `src/app/api/saas-admin/*`, plus `src/components/saas-admin/*`.
**Done when:** SaaS admin can list tenants, view a tenant's subscription, extend trials, change plans, suspend tenants, edit plan-module mappings, and view the audit log. All actions are audit-logged.

### Commit 7 — Trial sweep + polish
**Files:** `src/app/api/cron/sweep-trials/route.ts`, `src/components/sms/Topbar.tsx` (warning banner when ≤7 days left), `scripts/seed-saas-admin.js` (extend to seed demo tenants in various states), `README.md` (update setup section).
**Done when:** Cron endpoint flips expired trials; trial-warning banner shows in the last week; README documents `CRON_SECRET`, `SAAS_ADMIN_BOOTSTRAP_EMAIL`, `SAAS_ADMIN_BOOTSTRAP_PASSWORD` env vars and the cron schedule.

---

## 11. Environment Variables (new)

```env
# Existing
SQLITE_DB_PATH=./school-data.db

# Auth
NEXTAUTH_SECRET=<32+ random chars>
NEXTAUTH_URL=http://localhost:3000

# SaaS admin bootstrap (used by scripts/seed-saas-admin.js on first run)
SAAS_ADMIN_BOOTSTRAP_EMAIL=owner@example.com
SAAS_ADMIN_BOOTSTRAP_PASSWORD=changeme-strong

# Cron
CRON_SECRET=<random>     # required on /api/cron/sweep-trials as X-Cron-Secret header
```

---

## 12. Security Notes

- **Password hashing:** bcrypt, 10 rounds. Never store plaintext.
- **JWT secret:** `NEXTAUTH_SECRET` must be set in production — middleware crashes loudly if missing.
- **Tenant scoping is enforced server-side** in `db-tenant.ts` — `loadState(tenantId, key)` takes `tenantId` as a *required parameter*. There is no global `loadState(key)` anymore for tenant data. The school-admin session can only ever read its own tenant_id (taken from JWT, not from request body).
- **SaaS admin impersonation** writes a row to `saas_audit_log` *before* issuing the impersonation JWT, with `actor_id` = saas admin and `payload.tenantId` = impersonated tenant. The impersonation JWT has `impersonatedBy: saasAdminId` so the UI can show a banner ("Viewing as Greenwood High — exit impersonation").
- **Rate limiting** is not in scope for the initial cut. Add a `next-safe`/`upstash` rate limiter on `/api/signup` and `/api/auth/callback/credentials` once traffic warrants it.
- **CORS:** the app is same-origin only. If a mobile app is added later, lock `/api/*` to a specific origin allowlist.

---

## 13. Future Work (out of scope, but designed for)

1. **Stripe integration.** Slot in behind `/api/billing/subscribe` — the route already exists; today it creates an audit-logged request, tomorrow it creates a Checkout Session.
2. **Multi-campus (Enterprise feature).** Add a `campuses` table (`tenant_id, id, name, address`); add `campus_id` column to `app_state_v2` (becomes part of the composite PK). The `features.multi_campus` flag is already in the schema; flipping it true just unlocks the campus switcher UI.
3. **Advanced AI (Enterprise feature).** `features.advanced_ai` gates the `AIAssistantModule` plus premium models. The flag already exists; the AI engine reads it via `/api/tenant/me`.
4. **Per-tenant backups.** `sqlite3` `.dump` filtered by `tenant_id` — script in `scripts/backup-tenant.js`.
5. **Data retention policy.** When a tenant cancels, schedule a 30-day grace period before deleting `app_state_v2 WHERE tenant_id=?`. Add a `cancelled_at` column to `subscriptions`.
6. **Prisma adoption.** Optional — the existing codebase intentionally uses raw `better-sqlite3` for sync performance. If Prisma is desired later, generate models from the v2 schema; the data layer in `db-tenant.ts` is a single swap point.

---

## 14. TL;DR

- **Multi-tenant by adding `tenant_id` to `app_state`** → composite PK `(tenant_id, key)`. Existing JSON-blob model unchanged.
- **NextAuth + JWT** for school users (cookie `edudesk_session`) and a **separate NextAuth** for SaaS admins (cookie `edudesk_saas_session`).
- **Trial = a `subscription` row** with `status='trial'` and `trial_ends_at = created + 30d`. Lazy expiry flip on login + 6-hour cron sweep.
- **Feature gating = `plans.modules` JSON column** seeded from code, editable by SaaS owner at runtime. Server-enforced via `assertModuleAccess()`; client mirrors via `planModules` Zustand field intersected with the existing `enabledModules` toggle.
- **SaaS admin panel at `/saas-admin/*`** — own layout, own session, own API namespace.
- **7 commits**, each shippable. Start with schema → auth → tenant-scoped data → signup/trial → UI gating → SaaS panel → cron/polish.
