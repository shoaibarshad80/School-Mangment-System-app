# EduDesk — Complete SaaS Guide

EduDesk is now a full multi-tenant School Management SaaS. One codebase powers:

| Surface | Route | Who | Notes |
|---|---|---|---|
| Platform website | `/` | visitors | live pricing from the DB, marketing, links to apply/signup |
| **School websites** | `/site/<slug>` | visitors | every school's own white-label public website (below) |
| Online admissions | `/apply?school=<slug>` | parents | public form → school admin dashboard, no login needed |
| School signup | `/signup` | school owners | self-serve: creates school + 30-day trial + admin account |
| Unified login | `/login` | everyone | role-based redirect after sign-in |
| School Admin app | `/school` | admin, accountant | the full 30+ module workspace (+ Admissions, Notices, Website) |
| Super Admin panel | `/saas-admin` | SaaS owner | schools, plans, applications, portal accounts, audit |
| Portals | `/portal` | teacher, student, parent | role-aware: attendance, marks, homework, fees, notices |
| Desktop app | Tauri | school | offline-first: same admin app against local Rust/SQLite |

## Starter accounts (seeded on first boot)

| Role | Email | Password | Lands on |
|---|---|---|---|
| SaaS owner | `admin@edudesk.com` | `edudesk123` | `/saas-admin` |
| School admin | `principal@demo.edu` | `demo123` | `/school` |
| Teacher | `teacher@demo.edu` | `teacher123` | `/portal` |
| Student | `student@demo.edu` | `student123` | `/portal` |
| Parent | `parent@demo.edu` | `parent123` | `/portal` |

All five are one-tap chips on the login page. Change/delete them from the
Super Admin → Schools → (school) → Portal accounts once you go live.

### Demo data pack

The starter accounts are not empty shells — a demo data pack
(`src/lib/demo-seed.ts`) links them to real records and fills the demo
school with 10 students, 4 teachers, 20 days of attendance, mid-term
marks, homework, two months of fee receipts and per-audience notices:

| Account | Linked record | What you'll see in the panel |
|---|---|---|
| `teacher@demo.edu` | Ms. Ayesha Malik (Senior Teacher) | her classes (Grade 5/4/2), 5+ students, exams, homework she posted |
| `student@demo.edu` | Ayaan Khan — Grade 5-A | 90% attendance over 20 days, 6 mid-term marks, 2 fee receipts, homework |
| `parent@demo.edu` | Father of Ayaan + Zoya (Grade 3-A) | both children side by side: attendance, marks, dues, notices |

The pack is idempotent and non-destructive — it only appends missing
records with fixed demo IDs, never touches other tenants or data you
synced yourself.

## School websites (white-label)

Every school on the platform gets its own public website at
`/site/<school-slug>` — e.g. the demo school lives at
**/site/demo-school**. It is the *school's* website (their name,
their accent colour, their content), not an EduDesk page:

- hero with live stats (students / teachers / classes / established)
- about + principal message, facilities, faculty from the real
  teachers, classes grid with fees (toggleable), public notices
- **Apply for admission** button → `/apply?school=<slug>` with the
  school preselected; submissions land in that school's Online
  Admissions module

Schools edit everything in **Admin → School Website**: tagline, motto,
about text, principal message, contact details, established year,
facilities, accent colour (6 palettes) and whether fees show publicly.
Settings live in the tenant's `app_state` under the `website` key
(`src/lib/website.ts`); a brand-new school already has a sensible
default site on day one. Suspended schools show a friendly "temporarily
unavailable" page.

## How the SaaS loop works

1. **Parents apply** on `/apply` → application lands in the school's
   **Online Admissions** module (and in the Super Admin → Applications page).
2. **School admin accepts** → the student is enrolled instantly (added to the
   Students module, first month fee marked outstanding) and appears in Fee
   Collection, Attendance, Results — everywhere.
3. **Portal accounts** are created by the Super Admin (Schools → school →
   Portal accounts): pick a role, enter email/password, and link the account
   to the real student/teacher record. Teacher/student/parent then sign in at
   `/login` and see exactly their own data.
4. **Notices** posted by the school admin appear in every portal, filtered by
   audience (all / teachers / students / parents).
5. **You (SaaS owner)** onboard schools, move them between plans, extend
   trials, suspend non-payers, set pricing (live on the website), and review
   everything in the audit log.

## Multi-tenancy model

- Tenants, subscriptions, plans, users, sessions, applications and notices
  live in relational SQLite tables (`src/lib/sqlite-adapter.ts`).
- Each school's operational data (students, fees, attendance, …) lives in the
  `app_state` key-value store, namespaced by tenant (`t_<id>:students`);
  the default demo school keeps the legacy unprefixed keys.
- Auth: scrypt password hashes + DB-backed sessions in an httpOnly cookie
  (`sms_session`, 30 days). Route guards: server-side for `/saas-admin`,
  client-side for `/school` (so the offline desktop build stays trusted).

## Offline / desktop

The Tauri build keeps the 11 `/api/state*` endpoints against the embedded
Rust backend — the admin app works fully offline. The web-only features
(login, portals, admissions) gracefully explain themselves on desktop.

## Pricing

Prices come from the `plans` table (Super Admin → Plans & Pricing), and the
website reads the same table — change a price and the site updates instantly.
Environment overrides (`PLAN_PRO_PRICE_CENTS`, …) seed initial values.
