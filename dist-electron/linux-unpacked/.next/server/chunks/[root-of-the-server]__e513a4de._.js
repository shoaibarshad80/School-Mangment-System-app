module.exports=[93695,(e,t,a)=>{t.exports=e.x("next/dist/shared/lib/no-fallback-error.external.js",()=>require("next/dist/shared/lib/no-fallback-error.external.js"))},14747,(e,t,a)=>{t.exports=e.x("path",()=>require("path"))},32319,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-unit-async-storage.external.js",()=>require("next/dist/server/app-render/work-unit-async-storage.external.js"))},24725,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/after-task-async-storage.external.js",()=>require("next/dist/server/app-render/after-task-async-storage.external.js"))},18622,(e,t,a)=>{t.exports=e.x("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js",()=>require("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js"))},56704,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-async-storage.external.js",()=>require("next/dist/server/app-render/work-async-storage.external.js"))},70406,(e,t,a)=>{t.exports=e.x("next/dist/compiled/@opentelemetry/api",()=>require("next/dist/compiled/@opentelemetry/api"))},22734,(e,t,a)=>{t.exports=e.x("fs",()=>require("fs"))},85148,(e,t,a)=>{t.exports=e.x("better-sqlite3-90e2652d1716b047",()=>require("better-sqlite3-90e2652d1716b047"))},43802,43930,e=>{"use strict";var t=e.i(85148),a=e.i(22734),r=e.i(14747);function n(e,t){let a=process.env[e];if(void 0===a||""===a)return t;let r=Number(a);return Number.isFinite(r)&&r>=0?r:t}let s={trial:{tier:"trial",name:"Free Trial",description:"30-day full access to core modules — no credit card required",priceMonthly:n("PLAN_TRIAL_PRICE_CENTS",0),trialDays:n("PLAN_TRIAL_DAYS",30),modules:["dashboard","students","teachers","attendance","fees","settings"],features:{multiCampus:!1,advancedAI:!1,customBranding:!1,dataExport:!1},maxStudents:n("PLAN_TRIAL_MAX_STUDENTS",50),maxUsers:n("PLAN_TRIAL_MAX_USERS",1)},pro:{tier:"pro",name:"Pro",description:"All modules unlocked — for a single campus school",priceMonthly:n("PLAN_PRO_PRICE_CENTS",4900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!1,advancedAI:!1,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_PRO_MAX_STUDENTS",0),maxUsers:n("PLAN_PRO_MAX_USERS",10)},enterprise:{tier:"enterprise",name:"Enterprise",description:"All modules + multi-campus + advanced AI — for school networks",priceMonthly:n("PLAN_ENTERPRISE_PRICE_CENTS",14900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!0,advancedAI:!0,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_ENTERPRISE_MAX_STUDENTS",0),maxUsers:n("PLAN_ENTERPRISE_MAX_USERS",50)}};function i(e){if(0===e)return"Free";let t=e/100;return`$${t%1==0?t:t.toFixed(2)}/mo`}e.s(["PLAN_DEFINITIONS",0,s,"formatPrice",()=>i],43930);let l=process.env.SQLITE_DB_PATH?r.default.isAbsolute(process.env.SQLITE_DB_PATH)?process.env.SQLITE_DB_PATH:r.default.resolve(process.cwd(),process.env.SQLITE_DB_PATH):r.default.join(process.cwd(),"school-data.db"),o=r.default.dirname(l);a.default.existsSync(o)||a.default.mkdirSync(o,{recursive:!0});let u=null;function d(){if(u)return u;try{(u=new t.default(l)).pragma("journal_mode = WAL"),u.pragma("foreign_keys = ON"),u.pragma("synchronous = NORMAL"),u.exec(`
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
    `);let e=u.prepare(`
      INSERT OR IGNORE INTO plans (tier, name, description, price_monthly, trial_days, modules, features, max_students, max_users)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);for(let t of Object.values(s))e.run(t.tier,t.name,t.description,t.priceMonthly,t.trialDays,JSON.stringify(t.modules),JSON.stringify(t.features),t.maxStudents,t.maxUsers);return u}catch(e){throw e?.code||e?.message,e}}let c=null,T=null,E=null,p=null,N=null,S=null;function L(){return c||(c=d().prepare(`INSERT INTO app_state (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`))}function m(){return p||(p=d().prepare("DELETE FROM app_state"))}function f(e,t){try{let a=JSON.stringify(t);return L().run(e,a),!0}catch(t){return console.error(`[SQLite] saveState('${e}') failed:`,t),!1}}function A(e,t){try{let a=(T||(T=d().prepare("SELECT value FROM app_state WHERE key = ? LIMIT 1"))).get(e);if(!a)return t;try{return JSON.parse(a.value)}catch{return t}}catch(a){return console.error(`[SQLite] loadState('${e}') failed:`,a),t}}function R(){try{let e=(E||(E=d().prepare("SELECT key, value FROM app_state"))).all(),t={};for(let a of e)try{t[a.key]=JSON.parse(a.value)}catch{}return t}catch(e){return console.error("[SQLite] loadAllState() failed:",e),{}}}function _(e){try{return d().transaction(e=>{for(let[t,a]of(m().run(),e))L().run(t,JSON.stringify(a))})(Object.entries(e)),!0}catch(e){return console.error("[SQLite] saveAllState() failed:",e),!1}}function h(){try{let e=(S||(S=d().prepare(`SELECT
       COUNT(*)                                AS collections,
       COALESCE(SUM(LENGTH(value)), 0)         AS size,
       MAX(updated_at)                          AS last_sync
     FROM app_state`))).get();if(!e)return{size:0,collections:0,lastSync:null};return{size:Number(e.size)||0,collections:Number(e.collections)||0,lastSync:e.last_sync?new Date(e.last_sync+"Z").toISOString():null}}catch(e){return console.error("[SQLite] getDbStats() failed:",e),{size:0,collections:0,lastSync:null}}}function O(){try{return m().run(),!0}catch(e){return console.error("[SQLite] clearAllState() failed:",e),!1}}function y(e){try{return(N||(N=d().prepare("DELETE FROM app_state WHERE key = ?"))).run(e),!0}catch(t){return console.error(`[SQLite] deleteState('${e}') failed:`,t),!1}}function U(){try{return d().prepare("SELECT 1").get(),{ok:!0}}catch(e){return{ok:!1,error:e?.code||e?.message||"unknown"}}}function v(){if(u){try{u.close()}catch{}u=null,c=null,T=null,E=null,p=null,N=null,S=null}}e.s(["DB_PATH",()=>l,"clearAllState",()=>O,"close",()=>v,"deleteState",()=>y,"getDb",()=>d,"getDbStats",()=>h,"loadAllState",()=>R,"loadState",()=>A,"saveAllState",()=>_,"saveState",()=>f,"testConnection",()=>U],43802)},62562,(e,t,a)=>{t.exports=e.x("module",()=>require("module"))},43793,e=>{"use strict";var t=e.i(22734),a=e.i(14747),r=e.i(62562);let n=null;try{(0,r.createRequire)({get url(){return`file://${e.P("src/lib/db.ts")}`}}.url),n=e.r(43802)}catch(e){console.warn("[db] better-sqlite3 failed to load — falling back to file-based JSON store.","\n  Error:",e?.message||String(e),"\n  To enable SQLite: run `npm install` to install native binaries.")}function s(){return null!==n}let i=a.default.join(process.cwd(),"school-data.json"),l=a.default.dirname(i);t.default.existsSync(l)||t.default.mkdirSync(l,{recursive:!0});let o=null;function u(){if(o)return o;try{if(t.default.existsSync(i)){let e=t.default.readFileSync(i,"utf-8");o=JSON.parse(e)}else o={}}catch(e){console.error("[FileDB] Failed to load:",e),o={}}return o}function d(){try{return t.default.writeFileSync(i,JSON.stringify(o,null,2),"utf-8"),!0}catch(e){return console.error("[FileDB] Failed to save:",e),!1}}function c(e,t){if(s())return n.saveState(e,t);try{return u()[e]=t,d()}catch(e){return console.error("[FileDB] saveState error:",e),!1}}function T(e,t){if(s())return n.loadState(e,t);try{let a=u();return e in a?a[e]:t}catch(e){return t}}function E(){return s()?n.loadAllState():u()}function p(e){if(s())return n.saveAllState(e);try{return o={...e},d()}catch(e){return console.error("[FileDB] saveAllState error:",e),!1}}function N(){if(s())return n.getDbStats();try{let e=u(),a=0;try{a=t.default.statSync(i).size}catch{}return{size:a,collections:Object.keys(e).length,lastSync:new Date().toISOString()}}catch{return{size:0,collections:0,lastSync:null}}}function S(){if(s())return n.clearAllState();try{return o={},d()}catch(e){return console.error("[FileDB] clearAllState error:",e),!1}}function L(){return s()?{...n.testConnection(),backend:"sqlite"}:{ok:!0,backend:"file"}}function m(){return s()?n.DB_PATH:i}let f=s()?n.DB_PATH:i;e.s(["DB_PATH",0,f,"clearAllState",()=>S,"getDbPath",()=>m,"getDbStats",()=>N,"loadAllState",()=>E,"loadState",()=>T,"saveAllState",()=>p,"saveState",()=>c,"testConnection",()=>L])},58466,e=>{"use strict";var t=e.i(47909),a=e.i(74017),r=e.i(96250),n=e.i(59756),s=e.i(61916),i=e.i(74677),l=e.i(69741),o=e.i(16795),u=e.i(87718),d=e.i(95169),c=e.i(47587),T=e.i(66012),E=e.i(70101),p=e.i(26937),N=e.i(10372),S=e.i(93695);e.i(52474);var L=e.i(220),m=e.i(89171),f=e.i(43793);async function A(){let e=Date.now();try{let t=(0,f.testConnection)(),a=Date.now()-e;return m.NextResponse.json({success:t.ok,backend:t.backend,dbPath:(0,f.getDbPath)(),responseTimeMs:a,timestamp:new Date().toISOString(),...t.error?{error:t.error}:{}},{status:t.ok?200:503})}catch(t){return m.NextResponse.json({success:!1,backend:"unknown",responseTimeMs:Date.now()-e,error:t?.message||"Health check failed",timestamp:new Date().toISOString()},{status:503})}}e.s(["GET",()=>A,"dynamic",0,"force-dynamic"],27672);var R=e.i(27672);let _=new t.AppRouteRouteModule({definition:{kind:a.RouteKind.APP_ROUTE,page:"/api/state/health/route",pathname:"/api/state/health",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/src/app/api/state/health/route.ts",nextConfigOutput:"standalone",userland:R}),{workAsyncStorage:h,workUnitAsyncStorage:O,serverHooks:y}=_;function U(){return(0,r.patchFetch)({workAsyncStorage:h,workUnitAsyncStorage:O})}async function v(e,t,r){_.isDev&&(0,n.addRequestMeta)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let m="/api/state/health/route";m=m.replace(/\/index$/,"")||"/";let f=await _.prepare(e,t,{srcPage:m,multiZoneDraftMode:!1});if(!f)return t.statusCode=400,t.end("Bad Request"),null==r.waitUntil||r.waitUntil.call(r,Promise.resolve()),null;let{buildId:A,params:R,nextConfig:h,parsedUrl:O,isDraftMode:y,prerenderManifest:U,routerServerContext:v,isOnDemandRevalidate:I,revalidateOnlyGenerated:x,resolvedPathname:g,clientReferenceManifest:C,serverActionsManifest:b}=f,D=(0,l.normalizeAppPath)(m),w=!!(U.dynamicRoutes[D]||U.routes[g]),X=async()=>((null==v?void 0:v.render404)?await v.render404(e,t,O,!1):t.end("This page could not be found"),null);if(w&&!y){let e=!!U.routes[g],t=U.dynamicRoutes[D];if(t&&!1===t.fallback&&!e){if(h.experimental.adapterPath)return await X();throw new S.NoFallbackError}}let P=null;!w||_.isDev||y||(P="/index"===(P=g)?"/":P);let F=!0===_.isDev||!w,k=w&&!F;b&&C&&(0,i.setManifestsSingleton)({page:m,clientReferenceManifest:C,serverActionsManifest:b});let M=e.method||"GET",H=(0,s.getTracer)(),B=H.getActiveScopeSpan(),q={params:R,prerenderManifest:U,renderOpts:{experimental:{authInterrupts:!!h.experimental.authInterrupts},cacheComponents:!!h.cacheComponents,supportsDynamicResponse:F,incrementalCache:(0,n.getRequestMeta)(e,"incrementalCache"),cacheLifeProfiles:h.cacheLife,waitUntil:r.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0,onInstrumentationRequestError:(t,a,r,n)=>_.onRequestError(e,t,r,n,v)},sharedContext:{buildId:A}},j=new o.NodeNextRequest(e),K=new o.NodeNextResponse(t),Y=u.NextRequestAdapter.fromNodeNextRequest(j,(0,u.signalFromNodeResponse)(t));try{let i=async e=>_.handle(Y,q).finally(()=>{if(!e)return;e.setAttributes({"http.status_code":t.statusCode,"next.rsc":!1});let a=H.getRootSpanAttributes();if(!a)return;if(a.get("next.span_type")!==d.BaseServerSpan.handleRequest)return void console.warn(`Unexpected root span type '${a.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let r=a.get("next.route");if(r){let t=`${M} ${r}`;e.setAttributes({"next.route":r,"http.route":r,"next.span_name":t}),e.updateName(t)}else e.updateName(`${M} ${m}`)}),l=!!(0,n.getRequestMeta)(e,"minimalMode"),o=async n=>{var s,o;let u=async({previousCacheEntry:a})=>{try{if(!l&&I&&x&&!a)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let s=await i(n);e.fetchMetrics=q.renderOpts.fetchMetrics;let o=q.renderOpts.pendingWaitUntil;o&&r.waitUntil&&(r.waitUntil(o),o=void 0);let u=q.renderOpts.collectedTags;if(!w)return await (0,T.sendResponse)(j,K,s,q.renderOpts.pendingWaitUntil),null;{let e=await s.blob(),t=(0,E.toNodeOutgoingHttpHeaders)(s.headers);u&&(t[N.NEXT_CACHE_TAGS_HEADER]=u),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let a=void 0!==q.renderOpts.collectedRevalidate&&!(q.renderOpts.collectedRevalidate>=N.INFINITE_CACHE)&&q.renderOpts.collectedRevalidate,r=void 0===q.renderOpts.collectedExpire||q.renderOpts.collectedExpire>=N.INFINITE_CACHE?void 0:q.renderOpts.collectedExpire;return{value:{kind:L.CachedRouteKind.APP_ROUTE,status:s.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:a,expire:r}}}}catch(t){throw(null==a?void 0:a.isStale)&&await _.onRequestError(e,t,{routerKind:"App Router",routePath:m,routeType:"route",revalidateReason:(0,c.getRevalidateReason)({isStaticGeneration:k,isOnDemandRevalidate:I})},!1,v),t}},d=await _.handleResponse({req:e,nextConfig:h,cacheKey:P,routeKind:a.RouteKind.APP_ROUTE,isFallback:!1,prerenderManifest:U,isRoutePPREnabled:!1,isOnDemandRevalidate:I,revalidateOnlyGenerated:x,responseGenerator:u,waitUntil:r.waitUntil,isMinimalMode:l});if(!w)return null;if((null==d||null==(s=d.value)?void 0:s.kind)!==L.CachedRouteKind.APP_ROUTE)throw Object.defineProperty(Error(`Invariant: app-route received invalid cache entry ${null==d||null==(o=d.value)?void 0:o.kind}`),"__NEXT_ERROR_CODE",{value:"E701",enumerable:!1,configurable:!0});l||t.setHeader("x-nextjs-cache",I?"REVALIDATED":d.isMiss?"MISS":d.isStale?"STALE":"HIT"),y&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let S=(0,E.fromNodeOutgoingHttpHeaders)(d.value.headers);return l&&w||S.delete(N.NEXT_CACHE_TAGS_HEADER),!d.cacheControl||t.getHeader("Cache-Control")||S.get("Cache-Control")||S.set("Cache-Control",(0,p.getCacheControlHeader)(d.cacheControl)),await (0,T.sendResponse)(j,K,new Response(d.value.body,{headers:S,status:d.value.status||200})),null};B?await o(B):await H.withPropagatedContext(e.headers,()=>H.trace(d.BaseServerSpan.handleRequest,{spanName:`${M} ${m}`,kind:s.SpanKind.SERVER,attributes:{"http.method":M,"http.target":e.url}},o))}catch(t){if(t instanceof S.NoFallbackError||await _.onRequestError(e,t,{routerKind:"App Router",routePath:D,routeType:"route",revalidateReason:(0,c.getRevalidateReason)({isStaticGeneration:k,isOnDemandRevalidate:I})},!1,v),w)throw t;return await (0,T.sendResponse)(j,K,new Response(null,{status:500})),null}}e.s(["handler",()=>v,"patchFetch",()=>U,"routeModule",()=>_,"serverHooks",()=>y,"workAsyncStorage",()=>h,"workUnitAsyncStorage",()=>O],58466)}];

//# sourceMappingURL=%5Broot-of-the-server%5D__e513a4de._.js.map