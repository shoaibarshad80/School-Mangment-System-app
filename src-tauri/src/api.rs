// ═══════════════════════════════════════════════════════════════
// HTTP API — Rust mirror of ALL Next.js route handlers
//
// Every endpoint returns byte-compatible JSON with the Next.js
// version, so the frontend works unchanged in both modes:
//
//   Browser mode  → fetch("/api/state")        → Next.js route.ts
//   Desktop mode  → apiFetch("/api/state")     → this Rust server
//
// Endpoints (13 total — 11 original + reactivate + trailing health):
//   GET    /api/state
//   POST   /api/state           ({state} or {key, value})
//   DELETE /api/state
//   GET    /api/state/health
//   GET    /api/plans
//   GET    /api/saas-admin/plans
//   PATCH  /api/saas-admin/plans
//   POST   /api/saas-admin/plans/update            (form)
//   POST   /api/saas-admin/schools/{id}/change-plan (form)
//   POST   /api/saas-admin/schools/{id}/suspend    (form)
//   POST   /api/saas-admin/schools/{id}/reactivate (form)
//   POST   /api/saas-admin/schools/{id}/extend-trial (form)
// ═══════════════════════════════════════════════════════════════

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
    Form, Json, Router,
};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use tower_http::cors::CorsLayer;

use crate::db::{self, Db};

pub struct AppState {
    pub db: Db,
}

type SharedState = Arc<AppState>;

// ─── Helpers ───

fn json_response(v: Value) -> Response {
    Json(v).into_response()
}

fn error_response(status: StatusCode, msg: &str) -> Response {
    (status, Json(json!({ "error": msg }))).into_response()
}

fn valid_tier(tier: &str) -> bool {
    ["trial", "pro", "enterprise"].contains(&tier)
}

/// JS `parseInt(str)`: optional sign, then leading ASCII digits only.
/// parseInt("3.7") → 3, parseInt("14") → 14, parseInt("abc") → NaN,
/// parseInt(" 12abc") → 12, parseInt("-5") → -5.
fn parse_js_int(s: &str) -> Option<i64> {
    let t = s.trim_start();
    let b = t.as_bytes();
    let mut i = 0usize;
    if i < b.len() && (b[i] == b'+' || b[i] == b'-') {
        i += 1;
    }
    let start = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    if i == start {
        return None; // no digits — NaN in JS
    }
    t[..i].parse::<i64>().ok()
}

/// JS `parseFloat(str)`: optional sign, digits with optional single '.'
/// and optional exponent — the longest valid PREFIX (parseFloat stops at
/// the first invalid char, unlike Rust's f64 parse).
/// parseFloat("199.5") → 199.5, parseFloat("199.5abc") → 199.5.
fn parse_js_float(s: &str) -> Option<f64> {
    let t = s.trim_start();
    let b = t.as_bytes();
    let mut i = 0usize;
    if i < b.len() && (b[i] == b'+' || b[i] == b'-') {
        i += 1;
    }
    let mut seen_digits = false;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
        seen_digits = true;
    }
    if i < b.len() && b[i] == b'.' {
        i += 1;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
            seen_digits = true;
        }
    }
    if !seen_digits {
        return None;
    }
    if i < b.len() && (b[i] == b'e' || b[i] == b'E') {
        let mut j = i + 1;
        if j < b.len() && (b[j] == b'+' || b[j] == b'-') {
            j += 1;
        }
        let exp_start = j;
        while j < b.len() && b[j].is_ascii_digit() {
            j += 1;
        }
        if j > exp_start {
            i = j;
        }
    }
    t[..i].parse::<f64>().ok()
}

/// TS `isAdmin(req)` (saas-admin/plans/route.ts):
///   token = x-admin-token header OR SAAS_ADMIN_TOKEN env;
///   if SAAS_ADMIN_TOKEN is unset → open (dev mode).
/// Mirrors the TS logic exactly, including its fallback quirk.
fn is_admin(headers: &HeaderMap) -> bool {
    let expected = std::env::var("SAAS_ADMIN_TOKEN").ok();
    let expected = match expected {
        Some(t) if !t.is_empty() => t,
        _ => return true, // No token configured = open (dev mode)
    };
    let header_token = headers
        .get("x-admin-token")
        .and_then(|v| v.to_str().ok())
        .map(String::from);
    // TS: token = header || env  → absent header falls back to the env
    // value, which then equals `expected`. Only a WRONG header rejects.
    let token = header_token.unwrap_or_else(|| expected.clone());
    token == expected
}

// ═══════════════════════════════════════════════════════════════
// /api/state — the Zustand state-sync endpoint
// ═══════════════════════════════════════════════════════════════

/// GET /api/state — load all state (mirrors route.ts GET)
async fn get_state(State(state): State<SharedState>) -> Response {
    let state_obj = state.db.load_all_state();
    let stats = state.db.stats();
    json_response(json!({
        "success": true,
        "state": state_obj,
        "stats": {
            "size": stats.size,
            "collections": stats.collections,
            "lastSync": stats.last_sync,
        },
        "timestamp": db::now_iso(),
    }))
}

/// POST /api/state — save all state or one collection (mirrors route.ts POST)
async fn post_state(State(state): State<SharedState>, Json(body): Json<Value>) -> Response {
    // TS: `body.key && body.value !== undefined` — a non-empty (truthy)
    // key, and the value just has to BE PRESENT (an explicit null is a
    // legal value and gets stored as JSON null).
    let key = body
        .get("key")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(String::from);
    let has_value = body.get("value").is_some();

    if let (Some(key), true) = (key, has_value) {
        let value = body.get("value").unwrap();
        let ok = state.db.save_state(&key, value);
        return json_response(json!({ "success": ok, "key": key }));
    }

    // Full state save: TS `body.state && typeof body.state === "object"`
    // — objects AND arrays pass (typeof [] === "object").
    if let Some(s) = body.get("state") {
        if s.is_object() || s.is_array() {
            let ok = state.db.save_all_state(s);
            let stats = state.db.stats();
            return json_response(json!({
                "success": ok,
                "stats": {
                    "size": stats.size,
                    "collections": stats.collections,
                    "lastSync": stats.last_sync,
                },
                "timestamp": db::now_iso(),
            }));
        }
    }

    (
        StatusCode::BAD_REQUEST,
        Json(json!({
            "success": false,
            "error": "Invalid request body. Expected { state } or { key, value }"
        })),
    )
        .into_response()
}

/// DELETE /api/state — clear all data (mirrors route.ts DELETE)
async fn delete_state(State(state): State<SharedState>) -> Response {
    let ok = state.db.clear_all_state();
    json_response(json!({ "success": ok }))
}

/// GET /api/state/health — DB health check (mirrors health/route.ts)
async fn health(State(state): State<SharedState>) -> Response {
    let started = std::time::Instant::now();
    match state.db.test_connection() {
        Ok(()) => {
            let ms = started.elapsed().as_millis() as i64;
            json_response(json!({
                "success": true,
                "backend": "sqlite",
                "dbPath": state.db.path.display().to_string(),
                "responseTimeMs": ms,
                "timestamp": db::now_iso(),
            }))
        }
        Err(e) => {
            let ms = started.elapsed().as_millis() as i64;
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({
                    "success": false,
                    "backend": "sqlite",
                    "dbPath": state.db.path.display().to_string(),
                    "responseTimeMs": ms,
                    "error": e,
                    "timestamp": db::now_iso(),
                })),
            )
                .into_response()
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// /api/plans — public pricing
// ═══════════════════════════════════════════════════════════════

async fn public_plans(State(state): State<SharedState>) -> Response {
    match state.db.list_plans() {
        Ok(plans) => json_response(json!({ "success": true, "plans": plans })),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

// ═══════════════════════════════════════════════════════════════
// /api/saas-admin/plans — list + PATCH
// ═══════════════════════════════════════════════════════════════

async fn admin_plans(State(state): State<SharedState>, headers: HeaderMap) -> Response {
    if !is_admin(&headers) {
        return error_response(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    match state.db.list_plans_admin() {
        Ok(plans) => json_response(json!({ "success": true, "plans": plans })),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

/// PATCH /api/saas-admin/plans
/// Body: { tier, priceMonthly?, maxStudents?, maxUsers?, trialDays? }
async fn patch_plan(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if !is_admin(&headers) {
        return error_response(StatusCode::UNAUTHORIZED, "Unauthorized");
    }

    let tier = body.get("tier").and_then(|v| v.as_str()).unwrap_or("");
    if !valid_tier(tier) {
        return error_response(
            StatusCode::BAD_REQUEST,
            "Invalid tier. Must be 'trial', 'pro', or 'enterprise'",
        );
    }

    // TS: typeof x === "number" && x >= 0 — JSON numbers arrive as
    // f64 (ints AND floats both accepted, exactly like the TS handler).
    let num_field = |name: &str| -> Option<f64> {
        body.get(name)
            .and_then(|v| v.as_f64())
            .filter(|v| v.is_finite() && *v >= 0.0)
    };
    let price_monthly = num_field("priceMonthly");
    let max_students = num_field("maxStudents");
    let max_users = num_field("maxUsers");
    let trial_days = num_field("trialDays");

    if price_monthly.is_none()
        && max_students.is_none()
        && max_users.is_none()
        && trial_days.is_none()
    {
        return error_response(
            StatusCode::BAD_REQUEST,
            "No valid fields to update. Provide priceMonthly, maxStudents, maxUsers, or trialDays.",
        );
    }

    match state.db.update_plan(tier, price_monthly, max_students, max_users, trial_days) {
        Ok(Some(plan)) => json_response(json!({ "success": true, "plan": plan })),
        Ok(None) => error_response(
            StatusCode::NOT_FOUND,
            &format!("Plan '{}' not found", tier),
        ),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

// ═══════════════════════════════════════════════════════════════
// Form-based endpoints (same shape as the Next.js form handlers)
// ═══════════════════════════════════════════════════════════════

type FormData = Form<HashMap<String, String>>;

/// POST /api/saas-admin/plans/update — form-based price update
async fn update_plan_form(State(state): State<SharedState>, Form(form): FormData) -> Response {
    let tier = form.get("tier").map(String::as_str).unwrap_or("");
    // TS: parseFloat(formData.get("priceMonthly")) — prefix semantics.
    let price = form.get("priceMonthly").and_then(|v| parse_js_float(v));

    if !valid_tier(tier) {
        return error_response(StatusCode::BAD_REQUEST, "Invalid tier");
    }
    let dollars = match price {
        Some(d) if d >= 0.0 && d.is_finite() => d,
        _ => return error_response(StatusCode::BAD_REQUEST, "Invalid price"),
    };
    // TS: Math.round(priceDollars * 100) — JS numbers are float64
    let cents = (dollars * 100.0).round();

    match state.db.update_plan(tier, Some(cents), None, None, None) {
        Ok(_) => {
            // TS parity: the audit INSERT runs after the UPDATE; if it
            // fails (e.g. FK violation), the whole request is a 500.
            match state.db.audit_standalone(
                "plan_price_changed",
                &json!({ "tier": tier, "priceCents": cents }),
            ) {
                Ok(()) => Redirect::temporary("/saas-admin/plans?updated=true").into_response(),
                Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
            }
        }
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

/// POST /api/saas-admin/schools/{id}/change-plan
async fn change_plan_form(
    State(state): State<SharedState>,
    Path(id): Path<String>,
    Form(form): FormData,
) -> Response {
    let plan = form.get("plan").map(String::as_str).unwrap_or("");
    if !valid_tier(plan) {
        return error_response(StatusCode::BAD_REQUEST, "Invalid plan");
    }
    match state.db.change_plan(&id, plan) {
        Ok(()) => Redirect::temporary(&format!("/saas-admin/schools/{id}?changed=plan")).into_response(),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

/// POST /api/saas-admin/schools/{id}/suspend
async fn suspend_form(State(state): State<SharedState>, Path(id): Path<String>) -> Response {
    match state.db.set_tenant_status(&id, "suspended", "tenant_suspended") {
        Ok(_) => Redirect::temporary(&format!("/saas-admin/schools/{id}?suspended=true")).into_response(),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

/// POST /api/saas-admin/schools/{id}/reactivate
async fn reactivate_form(State(state): State<SharedState>, Path(id): Path<String>) -> Response {
    match state.db.set_tenant_status(&id, "active", "tenant_reactivated") {
        Ok(_) => Redirect::temporary(&format!("/saas-admin/schools/{id}?reactivated=true")).into_response(),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

/// POST /api/saas-admin/schools/{id}/extend-trial
async fn extend_trial_form(
    State(state): State<SharedState>,
    Path(id): Path<String>,
    Form(form): FormData,
) -> Response {
    // TS: parseInt(formData.get("days")) || 7 — prefix digits, NaN → 7,
    // and 0 is falsy so it ALSO becomes 7 (negative days pass through).
    let days: i64 = form
        .get("days")
        .and_then(|v| parse_js_int(v))
        .filter(|d| *d != 0)
        .unwrap_or(7);

    match state.db.extend_trial(&id, days) {
        Ok(_iso) => Redirect::temporary(&format!("/saas-admin/schools/{id}?extended={days}")).into_response(),
        Err(e) => error_response(StatusCode::INTERNAL_SERVER_ERROR, &e),
    }
}

// ═══════════════════════════════════════════════════════════════
// Router assembly
// ═══════════════════════════════════════════════════════════════

pub fn router(state: SharedState) -> Router {
    Router::new()
        .route("/api/state", get(get_state).post(post_state).delete(delete_state))
        .route("/api/state/health", get(health))
        .route("/api/plans", get(public_plans))
        .route("/api/saas-admin/plans", get(admin_plans).patch(patch_plan))
        .route("/api/saas-admin/plans/update", post(update_plan_form))
        .route("/api/saas-admin/schools/{id}/change-plan", post(change_plan_form))
        .route("/api/saas-admin/schools/{id}/suspend", post(suspend_form))
        .route("/api/saas-admin/schools/{id}/reactivate", post(reactivate_form))
        .route("/api/saas-admin/schools/{id}/extend-trial", post(extend_trial_form))
        .layer(CorsLayer::permissive())
        .with_state(state)
}
