module.exports=[93695,(e,t,a)=>{t.exports=e.x("next/dist/shared/lib/no-fallback-error.external.js",()=>require("next/dist/shared/lib/no-fallback-error.external.js"))},14747,(e,t,a)=>{t.exports=e.x("path",()=>require("path"))},32319,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-unit-async-storage.external.js",()=>require("next/dist/server/app-render/work-unit-async-storage.external.js"))},24725,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/after-task-async-storage.external.js",()=>require("next/dist/server/app-render/after-task-async-storage.external.js"))},18622,(e,t,a)=>{t.exports=e.x("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js",()=>require("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js"))},56704,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-async-storage.external.js",()=>require("next/dist/server/app-render/work-async-storage.external.js"))},70406,(e,t,a)=>{t.exports=e.x("next/dist/compiled/@opentelemetry/api",()=>require("next/dist/compiled/@opentelemetry/api"))},22734,(e,t,a)=>{t.exports=e.x("fs",()=>require("fs"))},85148,(e,t,a)=>{t.exports=e.x("better-sqlite3-90e2652d1716b047",()=>require("better-sqlite3-90e2652d1716b047"))},43802,43930,e=>{"use strict";var t=e.i(85148),a=e.i(22734),r=e.i(14747);function n(e,t){let a=process.env[e];if(void 0===a||""===a)return t;let r=Number(a);return Number.isFinite(r)&&r>=0?r:t}let s={trial:{tier:"trial",name:"Free Trial",description:"30-day full access to core modules — no credit card required",priceMonthly:n("PLAN_TRIAL_PRICE_CENTS",0),trialDays:n("PLAN_TRIAL_DAYS",30),modules:["dashboard","students","teachers","attendance","fees","settings"],features:{multiCampus:!1,advancedAI:!1,customBranding:!1,dataExport:!1},maxStudents:n("PLAN_TRIAL_MAX_STUDENTS",50),maxUsers:n("PLAN_TRIAL_MAX_USERS",1)},pro:{tier:"pro",name:"Pro",description:"All modules unlocked — for a single campus school",priceMonthly:n("PLAN_PRO_PRICE_CENTS",4900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!1,advancedAI:!1,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_PRO_MAX_STUDENTS",0),maxUsers:n("PLAN_PRO_MAX_USERS",10)},enterprise:{tier:"enterprise",name:"Enterprise",description:"All modules + multi-campus + advanced AI — for school networks",priceMonthly:n("PLAN_ENTERPRISE_PRICE_CENTS",14900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!0,advancedAI:!0,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_ENTERPRISE_MAX_STUDENTS",0),maxUsers:n("PLAN_ENTERPRISE_MAX_USERS",50)}};function i(e){if(0===e)return"Free";let t=e/100;return`$${t%1==0?t:t.toFixed(2)}/mo`}e.s(["PLAN_DEFINITIONS",0,s,"formatPrice",()=>i],43930);let o=process.env.SQLITE_DB_PATH?r.default.isAbsolute(process.env.SQLITE_DB_PATH)?process.env.SQLITE_DB_PATH:r.default.resolve(process.cwd(),process.env.SQLITE_DB_PATH):r.default.join(process.cwd(),"school-data.db"),l=r.default.dirname(o);a.default.existsSync(l)||a.default.mkdirSync(l,{recursive:!0});let d=null;function u(){if(d)return d;try{(d=new t.default(o)).pragma("journal_mode = WAL"),d.pragma("foreign_keys = ON"),d.pragma("synchronous = NORMAL"),d.exec(`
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
    `);let e=d.prepare(`
      INSERT OR IGNORE INTO plans (tier, name, description, price_monthly, trial_days, modules, features, max_students, max_users)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);for(let t of Object.values(s))e.run(t.tier,t.name,t.description,t.priceMonthly,t.trialDays,JSON.stringify(t.modules),JSON.stringify(t.features),t.maxStudents,t.maxUsers);return d}catch(e){throw e?.code||e?.message,e}}let c=null,T=null,E=null,p=null,N=null,L=null;function S(){return c||(c=u().prepare(`INSERT INTO app_state (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`))}function m(){return p||(p=u().prepare("DELETE FROM app_state"))}function R(e,t){try{let a=JSON.stringify(t);return S().run(e,a),!0}catch(t){return console.error(`[SQLite] saveState('${e}') failed:`,t),!1}}function _(e,t){try{let a=(T||(T=u().prepare("SELECT value FROM app_state WHERE key = ? LIMIT 1"))).get(e);if(!a)return t;try{return JSON.parse(a.value)}catch{return t}}catch(a){return console.error(`[SQLite] loadState('${e}') failed:`,a),t}}function A(){try{let e=(E||(E=u().prepare("SELECT key, value FROM app_state"))).all(),t={};for(let a of e)try{t[a.key]=JSON.parse(a.value)}catch{}return t}catch(e){return console.error("[SQLite] loadAllState() failed:",e),{}}}function O(e){try{return u().transaction(e=>{for(let[t,a]of(m().run(),e))S().run(t,JSON.stringify(a))})(Object.entries(e)),!0}catch(e){return console.error("[SQLite] saveAllState() failed:",e),!1}}function h(){try{let e=(L||(L=u().prepare(`SELECT
       COUNT(*)                                AS collections,
       COALESCE(SUM(LENGTH(value)), 0)         AS size,
       MAX(updated_at)                          AS last_sync
     FROM app_state`))).get();if(!e)return{size:0,collections:0,lastSync:null};return{size:Number(e.size)||0,collections:Number(e.collections)||0,lastSync:e.last_sync?new Date(e.last_sync+"Z").toISOString():null}}catch(e){return console.error("[SQLite] getDbStats() failed:",e),{size:0,collections:0,lastSync:null}}}function f(){try{return m().run(),!0}catch(e){return console.error("[SQLite] clearAllState() failed:",e),!1}}function U(e){try{return(N||(N=u().prepare("DELETE FROM app_state WHERE key = ?"))).run(e),!0}catch(t){return console.error(`[SQLite] deleteState('${e}') failed:`,t),!1}}function I(){try{return u().prepare("SELECT 1").get(),{ok:!0}}catch(e){return{ok:!1,error:e?.code||e?.message||"unknown"}}}function x(){if(d){try{d.close()}catch{}d=null,c=null,T=null,E=null,p=null,N=null,L=null}}e.s(["DB_PATH",()=>o,"clearAllState",()=>f,"close",()=>x,"deleteState",()=>U,"getDb",()=>u,"getDbStats",()=>h,"loadAllState",()=>A,"loadState",()=>_,"saveAllState",()=>O,"saveState",()=>R,"testConnection",()=>I],43802)},7950,e=>{"use strict";var t=e.i(47909),a=e.i(74017),r=e.i(96250),n=e.i(59756),s=e.i(61916),i=e.i(74677),o=e.i(69741),l=e.i(16795),d=e.i(87718),u=e.i(95169),c=e.i(47587),T=e.i(66012),E=e.i(70101),p=e.i(26937),N=e.i(10372),L=e.i(93695);e.i(52474);var S=e.i(220),m=e.i(89171),R=e.i(43802);async function _(e,{params:t}){let{id:a}=await t,r=(await e.formData()).get("plan");if(!r||!["trial","pro","enterprise"].includes(r))return m.NextResponse.json({error:"Invalid plan"},{status:400});try{let t=(0,R.getDb)();return t.prepare("SELECT id FROM subscriptions WHERE tenant_id = ?").get(a)?t.prepare("UPDATE subscriptions SET plan_tier = ?, status = ?, updated_at = datetime('now') WHERE tenant_id = ?").run(r,"trial"===r?"trial":"active",a):t.prepare("INSERT INTO subscriptions (id, tenant_id, plan_tier, status) VALUES (?, ?, ?, ?)").run(`sub-${Date.now()}`,a,r,"trial"===r?"trial":"active"),t.prepare("INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, ?, ?, ?)").run(`audit-${Date.now()}`,"saas-admin-001","plan_changed",a,JSON.stringify({to:r})),m.NextResponse.redirect(new URL(`/saas-admin/schools/${a}?changed=plan`,e.url))}catch(e){return m.NextResponse.json({error:e.message},{status:500})}}e.s(["POST",()=>_,"dynamic",0,"force-dynamic"],63366);var A=e.i(63366);let O=new t.AppRouteRouteModule({definition:{kind:a.RouteKind.APP_ROUTE,page:"/api/saas-admin/schools/[id]/change-plan/route",pathname:"/api/saas-admin/schools/[id]/change-plan",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/src/app/api/saas-admin/schools/[id]/change-plan/route.ts",nextConfigOutput:"standalone",userland:A}),{workAsyncStorage:h,workUnitAsyncStorage:f,serverHooks:U}=O;function I(){return(0,r.patchFetch)({workAsyncStorage:h,workUnitAsyncStorage:f})}async function x(e,t,r){O.isDev&&(0,n.addRequestMeta)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let m="/api/saas-admin/schools/[id]/change-plan/route";m=m.replace(/\/index$/,"")||"/";let R=await O.prepare(e,t,{srcPage:m,multiZoneDraftMode:!1});if(!R)return t.statusCode=400,t.end("Bad Request"),null==r.waitUntil||r.waitUntil.call(r,Promise.resolve()),null;let{buildId:_,params:A,nextConfig:h,parsedUrl:f,isDraftMode:U,prerenderManifest:I,routerServerContext:x,isOnDemandRevalidate:y,revalidateOnlyGenerated:v,resolvedPathname:g,clientReferenceManifest:C,serverActionsManifest:X}=R,w=(0,o.normalizeAppPath)(m),D=!!(I.dynamicRoutes[w]||I.routes[g]),b=async()=>((null==x?void 0:x.render404)?await x.render404(e,t,f,!1):t.end("This page could not be found"),null);if(D&&!U){let e=!!I.routes[g],t=I.dynamicRoutes[w];if(t&&!1===t.fallback&&!e){if(h.experimental.adapterPath)return await b();throw new L.NoFallbackError}}let P=null;!D||O.isDev||U||(P="/index"===(P=g)?"/":P);let F=!0===O.isDev||!D,M=D&&!F;X&&C&&(0,i.setManifestsSingleton)({page:m,clientReferenceManifest:C,serverActionsManifest:X});let k=e.method||"GET",H=(0,s.getTracer)(),q=H.getActiveScopeSpan(),j={params:A,prerenderManifest:I,renderOpts:{experimental:{authInterrupts:!!h.experimental.authInterrupts},cacheComponents:!!h.cacheComponents,supportsDynamicResponse:F,incrementalCache:(0,n.getRequestMeta)(e,"incrementalCache"),cacheLifeProfiles:h.cacheLife,waitUntil:r.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0,onInstrumentationRequestError:(t,a,r,n)=>O.onRequestError(e,t,r,n,x)},sharedContext:{buildId:_}},B=new l.NodeNextRequest(e),K=new l.NodeNextResponse(t),Y=d.NextRequestAdapter.fromNodeNextRequest(B,(0,d.signalFromNodeResponse)(t));try{let i=async e=>O.handle(Y,j).finally(()=>{if(!e)return;e.setAttributes({"http.status_code":t.statusCode,"next.rsc":!1});let a=H.getRootSpanAttributes();if(!a)return;if(a.get("next.span_type")!==u.BaseServerSpan.handleRequest)return void console.warn(`Unexpected root span type '${a.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let r=a.get("next.route");if(r){let t=`${k} ${r}`;e.setAttributes({"next.route":r,"http.route":r,"next.span_name":t}),e.updateName(t)}else e.updateName(`${k} ${m}`)}),o=!!(0,n.getRequestMeta)(e,"minimalMode"),l=async n=>{var s,l;let d=async({previousCacheEntry:a})=>{try{if(!o&&y&&v&&!a)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let s=await i(n);e.fetchMetrics=j.renderOpts.fetchMetrics;let l=j.renderOpts.pendingWaitUntil;l&&r.waitUntil&&(r.waitUntil(l),l=void 0);let d=j.renderOpts.collectedTags;if(!D)return await (0,T.sendResponse)(B,K,s,j.renderOpts.pendingWaitUntil),null;{let e=await s.blob(),t=(0,E.toNodeOutgoingHttpHeaders)(s.headers);d&&(t[N.NEXT_CACHE_TAGS_HEADER]=d),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let a=void 0!==j.renderOpts.collectedRevalidate&&!(j.renderOpts.collectedRevalidate>=N.INFINITE_CACHE)&&j.renderOpts.collectedRevalidate,r=void 0===j.renderOpts.collectedExpire||j.renderOpts.collectedExpire>=N.INFINITE_CACHE?void 0:j.renderOpts.collectedExpire;return{value:{kind:S.CachedRouteKind.APP_ROUTE,status:s.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:a,expire:r}}}}catch(t){throw(null==a?void 0:a.isStale)&&await O.onRequestError(e,t,{routerKind:"App Router",routePath:m,routeType:"route",revalidateReason:(0,c.getRevalidateReason)({isStaticGeneration:M,isOnDemandRevalidate:y})},!1,x),t}},u=await O.handleResponse({req:e,nextConfig:h,cacheKey:P,routeKind:a.RouteKind.APP_ROUTE,isFallback:!1,prerenderManifest:I,isRoutePPREnabled:!1,isOnDemandRevalidate:y,revalidateOnlyGenerated:v,responseGenerator:d,waitUntil:r.waitUntil,isMinimalMode:o});if(!D)return null;if((null==u||null==(s=u.value)?void 0:s.kind)!==S.CachedRouteKind.APP_ROUTE)throw Object.defineProperty(Error(`Invariant: app-route received invalid cache entry ${null==u||null==(l=u.value)?void 0:l.kind}`),"__NEXT_ERROR_CODE",{value:"E701",enumerable:!1,configurable:!0});o||t.setHeader("x-nextjs-cache",y?"REVALIDATED":u.isMiss?"MISS":u.isStale?"STALE":"HIT"),U&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let L=(0,E.fromNodeOutgoingHttpHeaders)(u.value.headers);return o&&D||L.delete(N.NEXT_CACHE_TAGS_HEADER),!u.cacheControl||t.getHeader("Cache-Control")||L.get("Cache-Control")||L.set("Cache-Control",(0,p.getCacheControlHeader)(u.cacheControl)),await (0,T.sendResponse)(B,K,new Response(u.value.body,{headers:L,status:u.value.status||200})),null};q?await l(q):await H.withPropagatedContext(e.headers,()=>H.trace(u.BaseServerSpan.handleRequest,{spanName:`${k} ${m}`,kind:s.SpanKind.SERVER,attributes:{"http.method":k,"http.target":e.url}},l))}catch(t){if(t instanceof L.NoFallbackError||await O.onRequestError(e,t,{routerKind:"App Router",routePath:w,routeType:"route",revalidateReason:(0,c.getRevalidateReason)({isStaticGeneration:M,isOnDemandRevalidate:y})},!1,x),D)throw t;return await (0,T.sendResponse)(B,K,new Response(null,{status:500})),null}}e.s(["handler",()=>x,"patchFetch",()=>I,"routeModule",()=>O,"serverHooks",()=>U,"workAsyncStorage",()=>h,"workUnitAsyncStorage",()=>f],7950)}];

//# sourceMappingURL=%5Broot-of-the-server%5D__84e5eeed._.js.map