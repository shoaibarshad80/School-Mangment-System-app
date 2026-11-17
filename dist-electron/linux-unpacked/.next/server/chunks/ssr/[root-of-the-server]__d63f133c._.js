module.exports=[22734,(a,b,c)=>{b.exports=a.x("fs",()=>require("fs"))},85148,(a,b,c)=>{b.exports=a.x("better-sqlite3-90e2652d1716b047",()=>require("better-sqlite3-90e2652d1716b047"))},12278,8543,a=>{"use strict";var b=a.i(85148),c=a.i(22734),d=a.i(14747);function e(a,b){let c=process.env[a];if(void 0===c||""===c)return b;let d=Number(c);return Number.isFinite(d)&&d>=0?d:b}let f={trial:{tier:"trial",name:"Free Trial",description:"30-day full access to core modules — no credit card required",priceMonthly:e("PLAN_TRIAL_PRICE_CENTS",0),trialDays:e("PLAN_TRIAL_DAYS",30),modules:["dashboard","students","teachers","attendance","fees","settings"],features:{multiCampus:!1,advancedAI:!1,customBranding:!1,dataExport:!1},maxStudents:e("PLAN_TRIAL_MAX_STUDENTS",50),maxUsers:e("PLAN_TRIAL_MAX_USERS",1)},pro:{tier:"pro",name:"Pro",description:"All modules unlocked — for a single campus school",priceMonthly:e("PLAN_PRO_PRICE_CENTS",4900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!1,advancedAI:!1,customBranding:!0,dataExport:!0},maxStudents:e("PLAN_PRO_MAX_STUDENTS",0),maxUsers:e("PLAN_PRO_MAX_USERS",10)},enterprise:{tier:"enterprise",name:"Enterprise",description:"All modules + multi-campus + advanced AI — for school networks",priceMonthly:e("PLAN_ENTERPRISE_PRICE_CENTS",14900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!0,advancedAI:!0,customBranding:!0,dataExport:!0},maxStudents:e("PLAN_ENTERPRISE_MAX_STUDENTS",0),maxUsers:e("PLAN_ENTERPRISE_MAX_USERS",50)}};function g(a){let b=new Date;return Math.ceil((new Date(a).getTime()-b.getTime())/864e5)}function h(a){if(0===a)return"Free";let b=a/100;return`$${b%1==0?b:b.toFixed(2)}/mo`}a.s(["PLAN_DEFINITIONS",0,f,"daysRemainingInTrial",()=>g,"formatPrice",()=>h],8543);let i=process.env.SQLITE_DB_PATH?d.default.isAbsolute(process.env.SQLITE_DB_PATH)?process.env.SQLITE_DB_PATH:d.default.resolve(process.cwd(),process.env.SQLITE_DB_PATH):d.default.join(process.cwd(),"school-data.db"),j=d.default.dirname(i);c.default.existsSync(j)||c.default.mkdirSync(j,{recursive:!0});let k=null;function l(){if(k)return k;try{(k=new b.default(i)).pragma("journal_mode = WAL"),k.pragma("foreign_keys = ON"),k.pragma("synchronous = NORMAL"),k.exec(`
      CREATE TABLE IF NOT EXISTS app_state (
        key         TEXT PRIMARY KEY NOT NULL,
        value       TEXT NOT NULL,
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_app_state_updated_at ON app_state(updated_at);
      CREATE TABLE IF NOT EXISTS app_meta (
        key         TEXT PRIMARY KEY NOT NULL,
        value       TEXT NOT NULL,
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '1');
      INSERT OR IGNORE INTO app_meta (key, value) VALUES ('created_at', datetime('now'));

      -- ═══════════════════════════════════════════════════════════
      -- v2 SaaS TABLES — Multi-tenant subscription layer
      -- (see docs/SUBSCRIPTION_ARCHITECTURE.md \xa73)
      -- All CREATE TABLE IF NOT EXISTS — idempotent.
      -- ═══════════════════════════════════════════════════════════

      -- Tenants (one row per school)
      CREATE TABLE IF NOT EXISTS tenants (
        id           TEXT PRIMARY KEY NOT NULL,
        name         TEXT NOT NULL,
        slug         TEXT NOT NULL UNIQUE,
        domain       TEXT,
        status       TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active','suspended','deleted')),
        max_users    INTEGER NOT NULL DEFAULT 50,
        created_at   TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Plans (seeded from src/lib/plans.ts on boot, editable by SaaS admin)
      CREATE TABLE IF NOT EXISTS plans (
        tier          TEXT PRIMARY KEY NOT NULL,
        name          TEXT NOT NULL,
        description   TEXT,
        price_monthly INTEGER NOT NULL DEFAULT 0,
        trial_days    INTEGER NOT NULL DEFAULT 0,
        modules       TEXT NOT NULL DEFAULT '[]', -- JSON array of ModuleKey
        features      TEXT NOT NULL DEFAULT '{}', -- JSON object
        max_students  INTEGER NOT NULL DEFAULT 0,
        max_users     INTEGER NOT NULL DEFAULT 1,
        updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Subscriptions (one active per tenant; tracks trial + paid status)
      CREATE TABLE IF NOT EXISTS subscriptions (
        id              TEXT PRIMARY KEY NOT NULL,
        tenant_id       TEXT NOT NULL REFERENCES tenants(id),
        plan_tier       TEXT NOT NULL REFERENCES plans(tier),
        status          TEXT NOT NULL DEFAULT 'trial'
                          CHECK (status IN ('trial','trial_expired','active','past_due','canceled')),
        trial_ends_at   TEXT,
        current_period_start TEXT,
        current_period_end   TEXT,
        created_at      TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant ON subscriptions(tenant_id);

      -- School users (admin/teacher/accountant per tenant)
      CREATE TABLE IF NOT EXISTS users (
        id           TEXT PRIMARY KEY NOT NULL,
        tenant_id    TEXT NOT NULL REFERENCES tenants(id),
        email        TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        name         TEXT NOT NULL,
        role         TEXT NOT NULL DEFAULT 'admin'
                       CHECK (role IN ('admin','accountant','teacher')),
        status       TEXT NOT NULL DEFAULT 'active',
        created_at   TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (tenant_id, email)
      );
      CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);

      -- SaaS admins (the SaaS owner — YOU — who manages all tenants)
      CREATE TABLE IF NOT EXISTS saas_admins (
        id            TEXT PRIMARY KEY NOT NULL,
        email         TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name          TEXT NOT NULL,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Audit log (SaaS admin actions on tenants)
      CREATE TABLE IF NOT EXISTS saas_audit_log (
        id          TEXT PRIMARY KEY NOT NULL,
        admin_id    TEXT NOT NULL REFERENCES saas_admins(id),
        action      TEXT NOT NULL,
        tenant_id   TEXT REFERENCES tenants(id),
        details     TEXT, -- JSON
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_audit_tenant ON saas_audit_log(tenant_id);
    `);let a=k.prepare(`
      INSERT OR IGNORE INTO plans (tier, name, description, price_monthly, trial_days, modules, features, max_students, max_users)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);for(let b of Object.values(f))a.run(b.tier,b.name,b.description,b.priceMonthly,b.trialDays,JSON.stringify(b.modules),JSON.stringify(b.features),b.maxStudents,b.maxUsers);return k}catch(a){throw a?.code||a?.message,a}}a.s(["getDb",()=>l],12278)},96736,(a,b,c)=>{"use strict";function d(a){if("function"!=typeof WeakMap)return null;var b=new WeakMap,c=new WeakMap;return(d=function(a){return a?c:b})(a)}c._=function(a,b){if(!b&&a&&a.__esModule)return a;if(null===a||"object"!=typeof a&&"function"!=typeof a)return{default:a};var c=d(b);if(c&&c.has(a))return c.get(a);var e={__proto__:null},f=Object.defineProperty&&Object.getOwnPropertyDescriptor;for(var g in a)if("default"!==g&&Object.prototype.hasOwnProperty.call(a,g)){var h=f?Object.getOwnPropertyDescriptor(a,g):null;h&&(h.get||h.set)?Object.defineProperty(e,g,h):e[g]=a[g]}return e.default=a,c&&c.set(a,e),e}},790,(a,b,c)=>{let{createClientModuleProxy:d}=a.r(11857);a.n(d("[project]/node_modules/next/dist/client/app-dir/link.js <module evaluation>"))},84707,(a,b,c)=>{let{createClientModuleProxy:d}=a.r(11857);a.n(d("[project]/node_modules/next/dist/client/app-dir/link.js"))},97647,a=>{"use strict";a.i(790);var b=a.i(84707);a.n(b)},95936,(a,b,c)=>{"use strict";Object.defineProperty(c,"__esModule",{value:!0});var d={default:function(){return i},useLinkStatus:function(){return h.useLinkStatus}};for(var e in d)Object.defineProperty(c,e,{enumerable:!0,get:d[e]});let f=a.r(96736),g=a.r(7997),h=f._(a.r(97647));function i(a){let b=a.legacyBehavior,c="string"==typeof a.children||"number"==typeof a.children||"string"==typeof a.children?.type,d=a.children?.type?.$$typeof===Symbol.for("react.client.reference");return!b||c||d||(a.children?.type?.$$typeof===Symbol.for("react.lazy")?console.error("Using a Lazy Component as a direct child of `<Link legacyBehavior>` from a Server Component is not supported. If you need legacyBehavior, wrap your Lazy Component in a Client Component that renders the Link's `<a>` tag."):console.error("Using a Server Component as a direct child of `<Link legacyBehavior>` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's `<a>` tag.")),(0,g.jsx)(h.default,{...a})}("function"==typeof c.default||"object"==typeof c.default&&null!==c.default)&&void 0===c.default.__esModule&&(Object.defineProperty(c.default,"__esModule",{value:!0}),Object.assign(c.default,c),b.exports=c.default)},36726,a=>{"use strict";var b=a.i(7997),c=a.i(12278),d=a.i(95936);function e({children:a}){let e={tenants:0,active:0,trials:0,mrr:0};try{let a=(0,c.getDb)(),b=a.prepare("SELECT COUNT(*) as c FROM tenants WHERE status != 'deleted'").get(),d=a.prepare("SELECT COUNT(*) as c FROM tenants WHERE status = 'active'").get(),f=a.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'trial'").get(),g=a.prepare(`
      SELECT COALESCE(SUM(p.price_monthly), 0) as mrr
      FROM subscriptions s
      JOIN plans p ON s.plan_tier = p.tier
      WHERE s.status IN ('active') AND s.tenant_id IN (
        SELECT id FROM tenants WHERE status = 'active'
      )
    `).get();e={tenants:b?.c||0,active:d?.c||0,trials:f?.c||0,mrr:g?.mrr||0}}catch{}return(0,b.jsxs)("div",{className:"min-h-screen bg-muted/30 flex",children:[(0,b.jsxs)("aside",{className:"w-56 bg-[oklch(0.18_0.02_200)] text-white flex flex-col shrink-0",children:[(0,b.jsxs)("div",{className:"px-4 py-4 border-b border-white/10",children:[(0,b.jsx)("h1",{className:"font-bold text-sm",children:"EduDesk SaaS"}),(0,b.jsx)("p",{className:"text-[10px] text-white/50 uppercase tracking-wider mt-0.5",children:"Owner Panel"})]}),(0,b.jsxs)("nav",{className:"flex-1 px-2 py-3 space-y-1",children:[(0,b.jsx)(d.default,{href:"/saas-admin",className:"flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors",children:"📊 Dashboard"}),(0,b.jsx)(d.default,{href:"/saas-admin/schools",className:"flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors",children:"🏫 Schools"}),(0,b.jsx)(d.default,{href:"/saas-admin/plans",className:"flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors",children:"💳 Plans & Pricing"}),(0,b.jsx)(d.default,{href:"/saas-admin/audit",className:"flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors",children:"📋 Audit Log"})]}),(0,b.jsxs)("div",{className:"px-4 py-3 border-t border-white/10",children:[(0,b.jsx)("div",{className:"text-[10px] text-white/40 mb-1",children:"Logged in as"}),(0,b.jsx)("div",{className:"text-xs font-medium text-white/80",children:"admin@edudesk.com"}),(0,b.jsx)(d.default,{href:"/",className:"text-[10px] text-primary hover:underline mt-2 inline-block",children:"← Back to app"})]})]}),(0,b.jsxs)("div",{className:"flex-1 overflow-y-auto",children:[(0,b.jsxs)("header",{className:"bg-card border-b border-border/40 px-6 py-3 flex items-center justify-between sticky top-0 z-10",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("h2",{className:"text-sm font-semibold",children:"SaaS Owner Dashboard"}),(0,b.jsx)("p",{className:"text-[11px] text-muted-foreground",children:"Manage all schools, plans, and billing"})]}),(0,b.jsxs)("div",{className:"flex items-center gap-4 text-xs",children:[(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("p",{className:"text-[10px] text-muted-foreground uppercase",children:"MRR"}),(0,b.jsxs)("p",{className:"font-bold text-emerald-600",children:["$",(e.mrr/100).toFixed(0),"/mo"]})]}),(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("p",{className:"text-[10px] text-muted-foreground uppercase",children:"Schools"}),(0,b.jsx)("p",{className:"font-bold",children:e.tenants})]}),(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("p",{className:"text-[10px] text-muted-foreground uppercase",children:"On Trial"}),(0,b.jsx)("p",{className:"font-bold text-yellow-600",children:e.trials})]})]})]}),(0,b.jsx)("main",{className:"p-6",children:a})]})]})}a.s(["default",()=>e,"dynamic",0,"force-dynamic"])}];

//# sourceMappingURL=%5Broot-of-the-server%5D__d63f133c._.js.map