module.exports=[93695,(e,t,a)=>{t.exports=e.x("next/dist/shared/lib/no-fallback-error.external.js",()=>require("next/dist/shared/lib/no-fallback-error.external.js"))},14747,(e,t,a)=>{t.exports=e.x("path",()=>require("path"))},32319,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-unit-async-storage.external.js",()=>require("next/dist/server/app-render/work-unit-async-storage.external.js"))},24725,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/after-task-async-storage.external.js",()=>require("next/dist/server/app-render/after-task-async-storage.external.js"))},18622,(e,t,a)=>{t.exports=e.x("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js",()=>require("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js"))},56704,(e,t,a)=>{t.exports=e.x("next/dist/server/app-render/work-async-storage.external.js",()=>require("next/dist/server/app-render/work-async-storage.external.js"))},70406,(e,t,a)=>{t.exports=e.x("next/dist/compiled/@opentelemetry/api",()=>require("next/dist/compiled/@opentelemetry/api"))},22734,(e,t,a)=>{t.exports=e.x("fs",()=>require("fs"))},85148,(e,t,a)=>{t.exports=e.x("better-sqlite3-90e2652d1716b047",()=>require("better-sqlite3-90e2652d1716b047"))},43802,43930,e=>{"use strict";var t=e.i(85148),a=e.i(22734),r=e.i(14747);function n(e,t){let a=process.env[e];if(void 0===a||""===a)return t;let r=Number(a);return Number.isFinite(r)&&r>=0?r:t}let s={trial:{tier:"trial",name:"Free Trial",description:"30-day full access to core modules — no credit card required",priceMonthly:n("PLAN_TRIAL_PRICE_CENTS",0),trialDays:n("PLAN_TRIAL_DAYS",30),modules:["dashboard","students","teachers","attendance","fees","settings"],features:{multiCampus:!1,advancedAI:!1,customBranding:!1,dataExport:!1},maxStudents:n("PLAN_TRIAL_MAX_STUDENTS",50),maxUsers:n("PLAN_TRIAL_MAX_USERS",1)},pro:{tier:"pro",name:"Pro",description:"All modules unlocked — for a single campus school",priceMonthly:n("PLAN_PRO_PRICE_CENTS",4900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!1,advancedAI:!1,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_PRO_MAX_STUDENTS",0),maxUsers:n("PLAN_PRO_MAX_USERS",10)},enterprise:{tier:"enterprise",name:"Enterprise",description:"All modules + multi-campus + advanced AI — for school networks",priceMonthly:n("PLAN_ENTERPRISE_PRICE_CENTS",14900),trialDays:0,modules:["dashboard","students","teachers","staff","classes","timetable","attendance","salary","fees","defaulters","results","certificates","reports","analytics","users","settings","ledger","exam","library","transport","hostel","inventory","events","discipline","alumni","parent","sms","leave","concession","ai"],features:{multiCampus:!0,advancedAI:!0,customBranding:!0,dataExport:!0},maxStudents:n("PLAN_ENTERPRISE_MAX_STUDENTS",0),maxUsers:n("PLAN_ENTERPRISE_MAX_USERS",50)}};function i(e){if(0===e)return"Free";let t=e/100;return`$${t%1==0?t:t.toFixed(2)}/mo`}e.s(["PLAN_DEFINITIONS",0,s,"formatPrice",()=>i],43930);let o=process.env.SQLITE_DB_PATH?r.default.isAbsolute(process.env.SQLITE_DB_PATH)?process.env.SQLITE_DB_PATH:r.default.resolve(process.cwd(),process.env.SQLITE_DB_PATH):r.default.join(process.cwd(),"school-data.db"),l=r.default.dirname(o);a.default.existsSync(l)||a.default.mkdirSync(l,{recursive:!0});let u=null;function c(){if(u)return u;try{(u=new t.default(o)).pragma("journal_mode = WAL"),u.pragma("foreign_keys = ON"),u.pragma("synchronous = NORMAL"),u.exec(`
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
    `);for(let t of Object.values(s))e.run(t.tier,t.name,t.description,t.priceMonthly,t.trialDays,JSON.stringify(t.modules),JSON.stringify(t.features),t.maxStudents,t.maxUsers);return u}catch(e){throw e?.code||e?.message,e}}let d=null,T=null,E=null,p=null,N=null,S=null;function L(){return d||(d=c().prepare(`INSERT INTO app_state (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`))}function m(){return p||(p=c().prepare("DELETE FROM app_state"))}function f(e,t){try{let a=JSON.stringify(t);return L().run(e,a),!0}catch(t){return console.error(`[SQLite] saveState('${e}') failed:`,t),!1}}function A(e,t){try{let a=(T||(T=c().prepare("SELECT value FROM app_state WHERE key = ? LIMIT 1"))).get(e);if(!a)return t;try{return JSON.parse(a.value)}catch{return t}}catch(a){return console.error(`[SQLite] loadState('${e}') failed:`,a),t}}function R(){try{let e=(E||(E=c().prepare("SELECT key, value FROM app_state"))).all(),t={};for(let a of e)try{t[a.key]=JSON.parse(a.value)}catch{}return t}catch(e){return console.error("[SQLite] loadAllState() failed:",e),{}}}function _(e){try{return c().transaction(e=>{for(let[t,a]of(m().run(),e))L().run(t,JSON.stringify(a))})(Object.entries(e)),!0}catch(e){return console.error("[SQLite] saveAllState() failed:",e),!1}}function O(){try{let e=(S||(S=c().prepare(`SELECT
       COUNT(*)                                AS collections,
       COALESCE(SUM(LENGTH(value)), 0)         AS size,
       MAX(updated_at)                          AS last_sync
     FROM app_state`))).get();if(!e)return{size:0,collections:0,lastSync:null};return{size:Number(e.size)||0,collections:Number(e.collections)||0,lastSync:e.last_sync?new Date(e.last_sync+"Z").toISOString():null}}catch(e){return console.error("[SQLite] getDbStats() failed:",e),{size:0,collections:0,lastSync:null}}}function y(){try{return m().run(),!0}catch(e){return console.error("[SQLite] clearAllState() failed:",e),!1}}function h(e){try{return(N||(N=c().prepare("DELETE FROM app_state WHERE key = ?"))).run(e),!0}catch(t){return console.error(`[SQLite] deleteState('${e}') failed:`,t),!1}}function v(){try{return c().prepare("SELECT 1").get(),{ok:!0}}catch(e){return{ok:!1,error:e?.code||e?.message||"unknown"}}}function x(){if(u){try{u.close()}catch{}u=null,d=null,T=null,E=null,p=null,N=null,S=null}}e.s(["DB_PATH",()=>o,"clearAllState",()=>y,"close",()=>x,"deleteState",()=>h,"getDb",()=>c,"getDbStats",()=>O,"loadAllState",()=>R,"loadState",()=>A,"saveAllState",()=>_,"saveState",()=>f,"testConnection",()=>v],43802)},62562,(e,t,a)=>{t.exports=e.x("module",()=>require("module"))},43793,e=>{"use strict";var t=e.i(22734),a=e.i(14747),r=e.i(62562);let n=null;try{(0,r.createRequire)({get url(){return`file://${e.P("src/lib/db.ts")}`}}.url),n=e.r(43802)}catch(e){console.warn("[db] better-sqlite3 failed to load — falling back to file-based JSON store.","\n  Error:",e?.message||String(e),"\n  To enable SQLite: run `npm install` to install native binaries.")}function s(){return null!==n}let i=a.default.join(process.cwd(),"school-data.json"),o=a.default.dirname(i);t.default.existsSync(o)||t.default.mkdirSync(o,{recursive:!0});let l=null;function u(){if(l)return l;try{if(t.default.existsSync(i)){let e=t.default.readFileSync(i,"utf-8");l=JSON.parse(e)}else l={}}catch(e){console.error("[FileDB] Failed to load:",e),l={}}return l}function c(){try{return t.default.writeFileSync(i,JSON.stringify(l,null,2),"utf-8"),!0}catch(e){return console.error("[FileDB] Failed to save:",e),!1}}function d(e,t){if(s())return n.saveState(e,t);try{return u()[e]=t,c()}catch(e){return console.error("[FileDB] saveState error:",e),!1}}function T(e,t){if(s())return n.loadState(e,t);try{let a=u();return e in a?a[e]:t}catch(e){return t}}function E(){return s()?n.loadAllState():u()}function p(e){if(s())return n.saveAllState(e);try{return l={...e},c()}catch(e){return console.error("[FileDB] saveAllState error:",e),!1}}function N(){if(s())return n.getDbStats();try{let e=u(),a=0;try{a=t.default.statSync(i).size}catch{}return{size:a,collections:Object.keys(e).length,lastSync:new Date().toISOString()}}catch{return{size:0,collections:0,lastSync:null}}}function S(){if(s())return n.clearAllState();try{return l={},c()}catch(e){return console.error("[FileDB] clearAllState error:",e),!1}}function L(){return s()?{...n.testConnection(),backend:"sqlite"}:{ok:!0,backend:"file"}}function m(){return s()?n.DB_PATH:i}let f=s()?n.DB_PATH:i;e.s(["DB_PATH",0,f,"clearAllState",()=>S,"getDbPath",()=>m,"getDbStats",()=>N,"loadAllState",()=>E,"loadState",()=>T,"saveAllState",()=>p,"saveState",()=>d,"testConnection",()=>L])},22747,e=>{"use strict";var t=e.i(47909),a=e.i(74017),r=e.i(96250),n=e.i(59756),s=e.i(61916),i=e.i(74677),o=e.i(69741),l=e.i(16795),u=e.i(87718),c=e.i(95169),d=e.i(47587),T=e.i(66012),E=e.i(70101),p=e.i(26937),N=e.i(10372),S=e.i(93695);e.i(52474);var L=e.i(220),m=e.i(89171),f=e.i(43793);async function A(){try{let e=(0,f.loadAllState)(),t=(0,f.getDbStats)();return m.NextResponse.json({success:!0,state:e,stats:t,timestamp:new Date().toISOString()})}catch(e){return console.error("[API /state GET] Error:",e),m.NextResponse.json({success:!1,error:e.message||"Failed to load state"},{status:500})}}async function R(e){try{let t=await e.json();if(t.key&&void 0!==t.value){let e=(0,f.saveState)(t.key,t.value);return m.NextResponse.json({success:e,key:t.key})}if(t.state&&"object"==typeof t.state){let e=(0,f.saveAllState)(t.state),a=(0,f.getDbStats)();return m.NextResponse.json({success:e,stats:a,timestamp:new Date().toISOString()})}return m.NextResponse.json({success:!1,error:"Invalid request body. Expected { state } or { key, value }"},{status:400})}catch(e){return console.error("[API /state POST] Error:",e),m.NextResponse.json({success:!1,error:e.message||"Failed to save state"},{status:500})}}async function _(){try{let{clearAllState:t}=await e.A(89186),a=t();return m.NextResponse.json({success:a})}catch(e){return m.NextResponse.json({success:!1,error:e.message||"Failed to clear state"},{status:500})}}e.s(["DELETE",()=>_,"GET",()=>A,"POST",()=>R,"dynamic",0,"force-dynamic"],1431);var O=e.i(1431);let y=new t.AppRouteRouteModule({definition:{kind:a.RouteKind.APP_ROUTE,page:"/api/state/route",pathname:"/api/state",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/src/app/api/state/route.ts",nextConfigOutput:"standalone",userland:O}),{workAsyncStorage:h,workUnitAsyncStorage:v,serverHooks:x}=y;function I(){return(0,r.patchFetch)({workAsyncStorage:h,workUnitAsyncStorage:v})}async function U(e,t,r){y.isDev&&(0,n.addRequestMeta)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let m="/api/state/route";m=m.replace(/\/index$/,"")||"/";let f=await y.prepare(e,t,{srcPage:m,multiZoneDraftMode:!1});if(!f)return t.statusCode=400,t.end("Bad Request"),null==r.waitUntil||r.waitUntil.call(r,Promise.resolve()),null;let{buildId:A,params:R,nextConfig:_,parsedUrl:O,isDraftMode:h,prerenderManifest:v,routerServerContext:x,isOnDemandRevalidate:I,revalidateOnlyGenerated:U,resolvedPathname:g,clientReferenceManifest:C,serverActionsManifest:b}=f,D=(0,o.normalizeAppPath)(m),X=!!(v.dynamicRoutes[D]||v.routes[g]),w=async()=>((null==x?void 0:x.render404)?await x.render404(e,t,O,!1):t.end("This page could not be found"),null);if(X&&!h){let e=!!v.routes[g],t=v.dynamicRoutes[D];if(t&&!1===t.fallback&&!e){if(_.experimental.adapterPath)return await w();throw new S.NoFallbackError}}let P=null;!X||y.isDev||h||(P="/index"===(P=g)?"/":P);let F=!0===y.isDev||!X,k=X&&!F;b&&C&&(0,i.setManifestsSingleton)({page:m,clientReferenceManifest:C,serverActionsManifest:b});let M=e.method||"GET",j=(0,s.getTracer)(),B=j.getActiveScopeSpan(),H={params:R,prerenderManifest:v,renderOpts:{experimental:{authInterrupts:!!_.experimental.authInterrupts},cacheComponents:!!_.cacheComponents,supportsDynamicResponse:F,incrementalCache:(0,n.getRequestMeta)(e,"incrementalCache"),cacheLifeProfiles:_.cacheLife,waitUntil:r.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0,onInstrumentationRequestError:(t,a,r,n)=>y.onRequestError(e,t,r,n,x)},sharedContext:{buildId:A}},q=new l.NodeNextRequest(e),K=new l.NodeNextResponse(t),Y=u.NextRequestAdapter.fromNodeNextRequest(q,(0,u.signalFromNodeResponse)(t));try{let i=async e=>y.handle(Y,H).finally(()=>{if(!e)return;e.setAttributes({"http.status_code":t.statusCode,"next.rsc":!1});let a=j.getRootSpanAttributes();if(!a)return;if(a.get("next.span_type")!==c.BaseServerSpan.handleRequest)return void console.warn(`Unexpected root span type '${a.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let r=a.get("next.route");if(r){let t=`${M} ${r}`;e.setAttributes({"next.route":r,"http.route":r,"next.span_name":t}),e.updateName(t)}else e.updateName(`${M} ${m}`)}),o=!!(0,n.getRequestMeta)(e,"minimalMode"),l=async n=>{var s,l;let u=async({previousCacheEntry:a})=>{try{if(!o&&I&&U&&!a)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let s=await i(n);e.fetchMetrics=H.renderOpts.fetchMetrics;let l=H.renderOpts.pendingWaitUntil;l&&r.waitUntil&&(r.waitUntil(l),l=void 0);let u=H.renderOpts.collectedTags;if(!X)return await (0,T.sendResponse)(q,K,s,H.renderOpts.pendingWaitUntil),null;{let e=await s.blob(),t=(0,E.toNodeOutgoingHttpHeaders)(s.headers);u&&(t[N.NEXT_CACHE_TAGS_HEADER]=u),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let a=void 0!==H.renderOpts.collectedRevalidate&&!(H.renderOpts.collectedRevalidate>=N.INFINITE_CACHE)&&H.renderOpts.collectedRevalidate,r=void 0===H.renderOpts.collectedExpire||H.renderOpts.collectedExpire>=N.INFINITE_CACHE?void 0:H.renderOpts.collectedExpire;return{value:{kind:L.CachedRouteKind.APP_ROUTE,status:s.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:a,expire:r}}}}catch(t){throw(null==a?void 0:a.isStale)&&await y.onRequestError(e,t,{routerKind:"App Router",routePath:m,routeType:"route",revalidateReason:(0,d.getRevalidateReason)({isStaticGeneration:k,isOnDemandRevalidate:I})},!1,x),t}},c=await y.handleResponse({req:e,nextConfig:_,cacheKey:P,routeKind:a.RouteKind.APP_ROUTE,isFallback:!1,prerenderManifest:v,isRoutePPREnabled:!1,isOnDemandRevalidate:I,revalidateOnlyGenerated:U,responseGenerator:u,waitUntil:r.waitUntil,isMinimalMode:o});if(!X)return null;if((null==c||null==(s=c.value)?void 0:s.kind)!==L.CachedRouteKind.APP_ROUTE)throw Object.defineProperty(Error(`Invariant: app-route received invalid cache entry ${null==c||null==(l=c.value)?void 0:l.kind}`),"__NEXT_ERROR_CODE",{value:"E701",enumerable:!1,configurable:!0});o||t.setHeader("x-nextjs-cache",I?"REVALIDATED":c.isMiss?"MISS":c.isStale?"STALE":"HIT"),h&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let S=(0,E.fromNodeOutgoingHttpHeaders)(c.value.headers);return o&&X||S.delete(N.NEXT_CACHE_TAGS_HEADER),!c.cacheControl||t.getHeader("Cache-Control")||S.get("Cache-Control")||S.set("Cache-Control",(0,p.getCacheControlHeader)(c.cacheControl)),await (0,T.sendResponse)(q,K,new Response(c.value.body,{headers:S,status:c.value.status||200})),null};B?await l(B):await j.withPropagatedContext(e.headers,()=>j.trace(c.BaseServerSpan.handleRequest,{spanName:`${M} ${m}`,kind:s.SpanKind.SERVER,attributes:{"http.method":M,"http.target":e.url}},l))}catch(t){if(t instanceof S.NoFallbackError||await y.onRequestError(e,t,{routerKind:"App Router",routePath:D,routeType:"route",revalidateReason:(0,d.getRevalidateReason)({isStaticGeneration:k,isOnDemandRevalidate:I})},!1,x),X)throw t;return await (0,T.sendResponse)(q,K,new Response(null,{status:500})),null}}e.s(["handler",()=>U,"patchFetch",()=>I,"routeModule",()=>y,"serverHooks",()=>x,"workAsyncStorage",()=>h,"workUnitAsyncStorage",()=>v],22747)},89186,e=>{e.v(e=>Promise.resolve().then(()=>e(43793)))}];

//# sourceMappingURL=%5Broot-of-the-server%5D__0ed2b255._.js.map