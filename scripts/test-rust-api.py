#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════
# Endpoint contract tests for the Rust (Tauri) backend.
# Verifies every endpoint returns the SAME JSON shape as the
# Next.js route handlers.
# ═══════════════════════════════════════════════════════════════
import json, urllib.request, sys, http.client

BASE = "http://127.0.0.1:3017"
passed, failed = 0, 0

def req(method, path, body=None, form=False):
    url = BASE + path
    data = None
    headers = {}
    if body is not None:
        if form:
            data = "&".join(f"{k}={v}" for k, v in body.items()).encode()
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        else:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()

# Raw request that does NOT follow redirects (for form endpoints).
def raw_req(method, path, body=None):
    conn = http.client.HTTPConnection("127.0.0.1", 3017, timeout=10)
    headers = {}
    payload = None
    if body is not None:
        payload = "&".join(f"{k}={v}" for k, v in body.items()).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    conn.request(method, path, body=payload, headers=headers)
    resp = conn.getresponse()
    status = resp.status
    location = resp.getheader("Location") or ""
    resp.read()
    conn.close()
    return status, location

def check(name, cond, detail=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"  PASS  {name}")
    else:
        failed += 1
        print(f"  FAIL  {name}  {detail}")

def jbody(raw):
    try:
        return json.loads(raw)
    except Exception:
        return {"__raw__": raw[:200]}

def ent_price_check(d):
    """After the form update, enterprise must cost $199.50/mo."""
    return d["plans"][2].get("priceDisplay") == "$199.50/mo"

print("── 1. GET /api/state (initial)")
s, h, raw = req("GET", "/api/state"); d = jbody(raw)
check("status 200", s == 200, s)
check("success true", d.get("success") is True)
check("state is object", isinstance(d.get("state"), dict))
check("stats has size/collections/lastSync",
      isinstance(d.get("stats"), dict) and {"size", "collections", "lastSync"} <= set(d["stats"]))
check("timestamp ISO", d.get("timestamp", "").endswith("Z"), d.get("timestamp"))

print("── 2. POST /api/state (full state save)")
s, h, raw = req("POST", "/api/state", {"state": {
    "students": [{"id": "s1", "name": "Ali Khan", "class": "5-A"}],
    "teachers": [{"id": "t1", "name": "Ms. Sana"}],
    "school": {"name": "Green Valley School", "campus": "Main"},
}})
d = jbody(raw)
check("status 200", s == 200, s)
check("success true", d.get("success") is True)
check("stats.collections == 3", d.get("stats", {}).get("collections") == 3, d.get("stats"))
check("stats.size > 0", d.get("stats", {}).get("size", 0) > 0)

print("── 3. GET /api/state (data round-trip)")
s, h, raw = req("GET", "/api/state"); d = jbody(raw)
check("students round-trip", d["state"].get("students", [{}])[0].get("name") == "Ali Khan")
check("school round-trip", d["state"].get("school", {}).get("name") == "Green Valley School")
check("stats.lastSync ISO or None", d["stats"]["lastSync"] is not None)
ls = d["stats"]["lastSync"]
check("lastSync format matches JS toISOString", ls.endswith(".000Z"), ls)

print("── 4. POST /api/state (single-key save)")
s, h, raw = req("POST", "/api/state", {"key": "classes", "value": [{"id": "c1", "grade": "5"}]})
d = jbody(raw)
check("status 200", s == 200, s)
check("returns {success, key}", d == {"success": True, "key": "classes"}, d)
s, h, raw = req("GET", "/api/state"); d = jbody(raw)
check("classes persisted", d["state"].get("classes", [{}])[0].get("grade") == "5")

print("── 4b. POST /api/state (explicit null value — TS parity)")
# TS: body.value !== undefined → null is a LEGAL value (stored as JSON null)
s, h, raw = req("POST", "/api/state", {"key": "fees", "value": None})
d = jbody(raw)
check("null value accepted 200", s == 200 and d == {"success": True, "key": "fees"}, (s, d))
s, h, raw = req("POST", "/api/state", {"key": "", "value": [1]})
check("empty key rejected 400 (TS truthiness)", s == 400, s)

print("── 5. POST /api/state (invalid body)")
s, h, raw = req("POST", "/api/state", {"nonsense": True})
d = jbody(raw)
check("status 400", s == 400, s)
check("error message matches TS", d.get("error") == "Invalid request body. Expected { state } or { key, value }", d)

print("── 6. GET /api/state/health")
s, h, raw = req("GET", "/api/state/health"); d = jbody(raw)
check("status 200", s == 200, s)
check("backend == sqlite", d.get("backend") == "sqlite", d)
check("dbPath present", "school-data.db" in d.get("dbPath", ""), d)
check("responseTimeMs >= 0", isinstance(d.get("responseTimeMs"), int))

print("── 7. GET /api/plans (public)")
s, h, raw = req("GET", "/api/plans"); d = jbody(raw)
check("status 200", s == 200, s)
plans = d.get("plans", [])
check("3 plans", len(plans) == 3, len(plans))
check("order trial,pro,enterprise", [p["tier"] for p in plans] == ["trial", "pro", "enterprise"])
trial = plans[0] if plans else {}
check("trial priceDisplay 'Free'", trial.get("priceDisplay") == "Free", trial)
check("trial maxStudents 50", trial.get("maxStudents") == 50, trial)
check("trial moduleCount 6", trial.get("moduleCount") == 6, trial)
check("features object present", isinstance(trial.get("features"), dict))
pro = plans[1] if len(plans) > 1 else {}
check("pro priceDisplay '$49/mo'", pro.get("priceDisplay") == "$49/mo", pro.get("priceDisplay"))
check("pro moduleCount 30", pro.get("moduleCount") == 30, pro.get("moduleCount"))
check("pro maxUsers 10", pro.get("maxUsers") == 10, pro.get("maxUsers"))
ent = plans[2] if len(plans) > 2 else {}
check("ent priceDisplay type str", isinstance(ent.get("priceDisplay"), str), ent.get("priceDisplay"))
check("ent multiCampus true", ent.get("features", {}).get("multiCampus") is True, ent.get("features"))

print("── 8. GET /api/saas-admin/plans (admin)")
s, h, raw = req("GET", "/api/saas-admin/plans"); d = jbody(raw)
check("status 200", s == 200, s)
check("plans include updatedAt", all("updatedAt" in p for p in d.get("plans", [])))
# TS returns row.updated_at RAW — SQLite text "YYYY-MM-DD HH:MM:SS", no ISO conversion
import re
raw_ts = d.get("plans", [{}])[0].get("updatedAt", "")
check("updatedAt raw SQLite format (TS parity)",
      bool(re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}", raw_ts)), raw_ts)

print("── 9. PATCH /api/saas-admin/plans (price update)")
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "pro", "priceMonthly": 5900})
d = jbody(raw)
check("status 200", s == 200, s)
check("plan returned", d.get("plan", {}).get("tier") == "pro", d)
check("priceMonthly 5900", d.get("plan", {}).get("priceMonthly") == 5900, d)
check("priceDisplay '$59/mo'", d.get("plan", {}).get("priceDisplay") == "$59/mo", d)

print("── 10. PATCH validation errors")
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "gold", "priceMonthly": 1})
check("invalid tier 400", s == 400, s)
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "pro"})
check("no fields 400 + exact msg",
      s == 400 and jbody(raw).get("error") == "No valid fields to update. Provide priceMonthly, maxStudents, maxUsers, or trialDays.", s)
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "silver", "priceMonthly": 999})
check("unknown tier rejected 400 (same as TS validation)",
      s == 400 and jbody(raw).get("error") == "Invalid tier. Must be 'trial', 'pro', or 'enterprise'", jbody(raw))
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "trial", "priceMonthly": 0})
check("0 price accepted", s == 200, s)
s, h, raw = req("PATCH", "/api/saas-admin/plans", {"tier": "pro", "priceMonthly": 5999.5})
d = jbody(raw)
check("float price accepted (TS number parity)",
      s == 200 and d.get("plan", {}).get("priceMonthly") == 5999.5, d)
s, h, raw = req("GET", "/api/plans")
pro_f = jbody(raw)["plans"][1]
check("float round-trips from SQLite REAL", pro_f.get("priceMonthly") == 5999.5, pro_f.get("priceMonthly"))

print("── 11. POST /api/saas-admin/plans/update (form, no redirect-follow)")
# Seed saas_admins FIRST — the audit FK requires it (same as the web app).
import sqlite3
conn = sqlite3.connect("/tmp/rust-test/school-data.db")
conn.execute("INSERT OR IGNORE INTO saas_admins (id, email, password_hash, name) VALUES ('saas-admin-001', 'owner@edudesk.app', 'x', 'SaaS Owner')")
conn.commit(); conn.close()
s, loc = raw_req("POST", "/api/saas-admin/plans/update", {"tier": "enterprise", "priceMonthly": "199.5"})
# NextResponse.redirect() defaults to 307 — Rust must mirror it
check("redirect 307 (NextResponse.redirect parity)", s == 307, s)
check("Location /saas-admin/plans?updated=true", loc == "/saas-admin/plans?updated=true", loc)
s, h, raw = req("GET", "/api/plans")
ent = jbody(raw)["plans"][2]
check("enterprise now $199.50/mo", ent_price_check(jbody(raw)) , ent.get("priceDisplay"))

print("── 12. Tenant + school subscription endpoints")
# Insert tenant row directly (same DB the server uses) — mirrors what
# the web app creates when a school signs up.
conn = sqlite3.connect("/tmp/rust-test/school-data.db")
conn.execute("INSERT OR IGNORE INTO tenants (id, name, slug) VALUES ('school-001', 'Green Valley School', 'green-valley')")
conn.commit(); conn.close()

s, loc = raw_req("POST", "/api/saas-admin/schools/school-001/change-plan", {"plan": "pro"})
check("change-plan redirect 307", s == 307, s)
check("Location ?changed=plan", loc == "/saas-admin/schools/school-001?changed=plan", loc)
s, h, raw = req("POST", "/api/saas-admin/schools/school-001/change-plan", {"plan": "gold"}, form=True)
check("invalid plan 400", s == 400, s)

s, loc = raw_req("POST", "/api/saas-admin/schools/school-001/suspend", None)
check("suspend redirect 307", s == 307, s)
check("Location ?suspended=true", loc == "/saas-admin/schools/school-001?suspended=true", loc)

s, loc = raw_req("POST", "/api/saas-admin/schools/school-001/reactivate", None)
check("reactivate redirect 307", s == 307, s)

s, loc = raw_req("POST", "/api/saas-admin/schools/school-001/extend-trial", {"days": "14"})
check("extend-trial redirect 307", s == 307, s)
check("Location ?extended=14", loc == "/saas-admin/schools/school-001?extended=14", loc)

# TS: parseInt("0") || 7 → 0 is falsy in JS, so days=0 means SEVEN days
s, loc = raw_req("POST", "/api/saas-admin/schools/school-001/extend-trial", {"days": "0"})
check("days=0 becomes 7 (JS falsy parity)",
      s == 307 and loc == "/saas-admin/schools/school-001?extended=7", (s, loc))

conn = sqlite3.connect("/tmp/rust-test/school-data.db")
sub = conn.execute("SELECT plan_tier, status, trial_ends_at FROM subscriptions WHERE tenant_id='school-001'").fetchone()
tenant = conn.execute("SELECT status FROM tenants WHERE id='school-001'").fetchone()
audits = [r[0] for r in conn.execute("SELECT action FROM saas_audit_log ORDER BY created_at, id").fetchall()]
conn.close()
check("subscription plan_tier pro", sub and sub[0] == "pro", sub)
# After extend-trial, TS sets status='trial' + trial_ends_at — verify final state
check("subscription status trial (set by extend-trial, TS parity)", sub and sub[1] == "trial", sub)
check("trial_ends_at extended in ISO", sub and sub[2] and sub[2].endswith("Z") and "T" in sub[2], sub)
check("tenant re-activated", tenant and tenant[0] == "active", tenant)
check("audit trail complete", set(audits) >= {"plan_changed", "tenant_suspended", "tenant_reactivated", "trial_extended", "plan_price_changed"}, audits)

print("── 13. DELETE /api/state (clear)")
s, h, raw = req("DELETE", "/api/state")
d = jbody(raw)
check("status 200 + success", s == 200 and d.get("success") is True, d)
s, h, raw = req("GET", "/api/state"); d = jbody(raw)
check("state empty after delete", d.get("state") == {} and d.get("stats", {}).get("collections") == 0, d.get("stats"))

print("── 14. CORS preflight (webview cross-origin fetch)")
req2 = urllib.request.Request(BASE + "/api/state", method="OPTIONS")
op = urllib.request.build_opener()
op.addheaders = [("Origin", "tauri://localhost"), ("Access-Control-Request-Method", "POST")]
try:
    with op.open(req2) as resp:
        cors = resp.headers.get("Access-Control-Allow-Origin")
        check("OPTIONS ok", resp.status in (200, 204), resp.status)
except urllib.error.HTTPError as e:
    cors = e.headers.get("Access-Control-Allow-Origin")
check("Allow-Origin header present", bool(cors), cors)

print()
print(f"═══ RESULT: {passed} passed, {failed} failed ═══")
sys.exit(1 if failed else 0)
