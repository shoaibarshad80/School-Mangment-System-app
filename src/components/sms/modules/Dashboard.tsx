"use client";

import { useAppStore, localDateStr } from "@/lib/sms-store";
import { useNowTick } from "@/lib/use-now-tick";
import { TODAY_SCHEDULE } from "@/lib/sms-data";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  TrendingUp, TrendingDown,
  CalendarDays, Zap, Activity as ActivityIcon, ArrowRight,
  Receipt, CheckCircle2, UserPlus, FileText, BarChart3,
  CalendarClock, Users, School, Sparkles,
  ArrowUpRight, ArrowDownRight,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, Cell, LabelList,
  RadialBarChart, RadialBar, PolarAngleAxis,
  AreaChart, Area,
} from "recharts";
import { cn } from "@/lib/utils";

// ─── Number formatting ───
const fmtRs = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-PK")}`;
const fmtNum = (n: number) => Math.round(n).toLocaleString("en-PK");
const fmtK = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n);

// ─── Activity icons ───
const ACTIVITY_TONE: Record<string, { Icon: typeof ActivityIcon; tone: string }> = {
  fee:         { Icon: Receipt,       tone: "text-emerald-600" },
  attendance:  { Icon: CheckCircle2,  tone: "text-primary" },
  admission:   { Icon: UserPlus,      tone: "text-purple-600" },
  salary:      { Icon: FileText,      tone: "text-orange-600" },
  certificate: { Icon: FileText,      tone: "text-yellow-600" },
  system:      { Icon: ActivityIcon,  tone: "text-muted-foreground" },
};

const SCHEDULE_STATUS: Record<string, { dot: string; label: string; tone: string }> = {
  completed:      { dot: "bg-emerald-500",          label: "Done",  tone: "text-emerald-600" },
  "in-progress":  { dot: "bg-primary animate-pulse", label: "Live",  tone: "text-primary" },
  upcoming:       { dot: "bg-muted-foreground/30",   label: "Next",  tone: "text-muted-foreground" },
  break:          { dot: "bg-accent",               label: "Break", tone: "text-accent" },
};

const QUICK_ACTIONS: { label: string; desc: string; icon: typeof Zap; module: "fees" | "attendance" | "students" | "reports"; color: string }[] = [
  { label: "Collect Fee",     desc: "New receipt",    icon: Receipt,       module: "fees",       color: "text-emerald-300 bg-emerald-400/15" },
  { label: "Mark Attendance", desc: "Today's roll",   icon: CheckCircle2,  module: "attendance", color: "text-primary-foreground/90 bg-white/15" },
  { label: "Add Student",     desc: "New admission",  icon: UserPlus,      module: "students",   color: "text-purple-200 bg-purple-400/20" },
  { label: "View Reports",   desc: "Print / export",  icon: FileText,      module: "reports",    color: "text-orange-200 bg-orange-400/20" },
];

interface KPI {
  label: string;
  value: string;
  meta: string;
  icon: typeof Users;
  iconColor: string;
  trend?: { value: number; isUp: boolean };
  tone: "default" | "danger";
  onClick: () => void;
  action?: string;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardModule() {
  useNowTick();
  const { setActiveModule, school, feeCollections, students, teachers, staff, transactions, attendanceRecords, classes, activities, userName } = useAppStore();

  // ─── KPIs ───
  const todayStr = localDateStr();
  const monthStr = todayStr.slice(0, 7);
  const prevMonthDate = new Date(); prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, "0")}`;

  const activeStudents = students.filter(s => s.status === "Active");
  const defaulters = students.filter(s => (s.outstandingAmount || 0) > 0 && s.status === "Active");
  const pendingFees = defaulters.reduce((s, d) => s + (d.outstandingAmount || 0), 0);

  const todayReceipts = feeCollections.filter(f => f.date === todayStr);
  const todayFeeCollection = todayReceipts.reduce((s, f) => s + f.amount, 0);

  const monthCollections = feeCollections.filter(f => f.date.startsWith(monthStr));
  const monthlyCollected = monthCollections.reduce((s, f) => s + f.amount, 0);
  const prevMonthCollections = feeCollections.filter(f => f.date.startsWith(prevMonthStr));
  const prevMonthCollected = prevMonthCollections.reduce((s, f) => s + f.amount, 0);
  const collectionTrend = prevMonthCollected > 0 ? Math.round(((monthlyCollected - prevMonthCollected) / prevMonthCollected) * 100) : (monthlyCollected > 0 ? 100 : 0);

  // ─── Attendance ───
  const todayAtt = attendanceRecords.filter(r => r.date === todayStr);
  const presentToday = todayAtt.reduce((sum, r) => {
    if (r.status === "Present" || r.status === "Late") return sum + 1;
    if (r.status === "Half-Day") return sum + 0.5;
    return sum;
  }, 0);
  const todayAttEligible = todayAtt.filter(r => r.status !== "Leave").length;
  const todayAttendancePct = todayAttEligible > 0 ? Math.round((presentToday / todayAttEligible) * 100) : 0;
  const attendanceMarked = todayAtt.length > 0;
  const absentCount = todayAtt.filter(r => r.status === "Absent").length;
  const lateCount = todayAtt.filter(r => r.status === "Late").length;

  // ─── Fee trend (6 months) ───
  const feeTrend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const ms = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const collected = feeCollections.filter(f => f.date.startsWith(ms)).reduce((s, f) => s + f.amount, 0);
    return { month: d.toLocaleDateString("en-GB", { month: "short" }), collected, isCurrent: i === 5 };
  });

  const hasAnyCollection = feeCollections.length > 0;
  const maxCollected = Math.max(...feeTrend.map(d => d.collected), 0);
  const stepK = maxCollected > 500000 ? 100 : maxCollected > 200000 ? 50 : maxCollected > 100000 ? 25 : maxCollected > 50000 ? 10 : 5;
  const niceMax = maxCollected > 0 ? Math.ceil(maxCollected / (stepK * 1000)) * stepK * 1000 : stepK * 1000 * 4;
  const yTicks = Array.from({ length: 5 }, (_, i) => Math.round((niceMax * i) / 4));

  // ─── Attendance donut data ───
  const attendanceData = attendanceMarked ? [
    { name: "Present", value: presentToday, fill: "oklch(0.60 0.12 145)" },
    { name: "Late", value: lateCount, fill: "oklch(0.75 0.15 85)" },
    { name: "Absent", value: absentCount, fill: "oklch(0.55 0.18 25)" },
  ].filter(d => d.value > 0) : [];

  // ─── Student growth (last 6 months) ───
  const studentGrowth = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const ms = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const newThisMonth = students.filter(s => s.admissionDate && s.admissionDate.startsWith(ms)).length;
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const monthEndStr = `${ms}-${String(lastDay).padStart(2, "0")}`;
    const cumulative = students.filter(s => s.admissionDate && s.admissionDate <= monthEndStr).length;
    return { month: d.toLocaleDateString("en-GB", { month: "short" }), new: newThisMonth, total: cumulative };
  });

  // ─── KPI tiles ───
  const kpis: KPI[] = [
    {
      label: "Total Students",
      value: fmtNum(activeStudents.length),
      meta: `${classes.length} classes · ${teachers.length + (staff?.length || 0)} staff`,
      icon: Users,
      iconColor: "text-primary bg-primary/10",
      trend: studentGrowth[5]?.new ? { value: studentGrowth[5].new, isUp: true } : undefined,
      tone: "default",
      onClick: () => setActiveModule("students"),
    },
    {
      label: "Today's Collection",
      value: fmtRs(todayFeeCollection),
      meta: `${todayReceipts.length} receipt${todayReceipts.length === 1 ? "" : "s"} today`,
      icon: TrendingUp,
      iconColor: "text-emerald-600 bg-emerald-500/10",
      trend: collectionTrend !== 0 ? { value: Math.abs(collectionTrend), isUp: collectionTrend > 0 } : undefined,
      tone: "default",
      onClick: () => setActiveModule("fees"),
    },
    {
      label: "Today's Attendance",
      value: attendanceMarked ? `${todayAttendancePct}%` : "—",
      meta: attendanceMarked ? `${presentToday} of ${todayAttEligible} present` : "Not marked yet",
      icon: CheckCircle2,
      iconColor: "text-yellow-600 bg-yellow-500/10",
      tone: "default",
      onClick: () => setActiveModule("attendance"),
    },
    {
      label: "Outstanding Fees",
      value: fmtRs(pendingFees),
      meta: `${defaulters.length} defaulters`,
      icon: TrendingDown,
      iconColor: "text-red-600 bg-red-500/10",
      tone: "danger",
      onClick: () => setActiveModule("defaulters"),
      action: "Review",
    },
  ];

  return (
    <div className="space-y-3 fade-in">
      {/* ═══ Hero — greeting, live stats, one-tap actions ═══ */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-primary/85 text-primary-foreground shadow-[0_8px_30px_-6px_oklch(0.50_0.09_175_/_0.45)]">
        {/* Ambient depth */}
        <div className="absolute -top-24 -right-16 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 left-1/4 w-72 h-72 rounded-full bg-accent/20 blur-3xl opacity-60" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.12),transparent_55%)]" />

        <div className="relative p-4 md:p-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center overflow-hidden ring-1 ring-white/25 shadow-inner shrink-0">
                {school.logo ? (
                  <img src={school.logo} alt={school.name} className="w-full h-full object-cover" />
                ) : (
                  <School className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/70">{greeting()}, {userName?.split(" ")[0] || "Admin"}</p>
                <h2 className="text-xl md:text-2xl font-bold tracking-tight truncate leading-tight">{school.name || "School Management"}</h2>
                <p className="text-xs text-white/75 tabular-nums">
                  {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
                  {" · "}
                  {new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
            <div className="hidden md:flex flex-col items-end gap-1.5">
              <span className="text-[10px] px-2.5 py-1 rounded-full bg-white/15 font-medium backdrop-blur-md ring-1 ring-white/20 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />Session {school.session || "2026-27"}
              </span>
              {/* One-tap quick actions inside the hero */}
              <div className="flex gap-2">
                {QUICK_ACTIONS.map(action => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.label}
                      onClick={() => setActiveModule(action.module)}
                      title={`${action.label} — ${action.desc}`}
                      className={cn(
                        "group flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold backdrop-blur-md ring-1 ring-white/20 transition-all duration-200 hover:ring-white/40 hover:bg-white/20 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                        action.color.split(" ")[1]
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 transition-transform group-hover:scale-110" />
                      {action.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Inline stat chips — the three numbers that matter, right in the hero */}
          <div className="mt-4 grid grid-cols-3 gap-2 max-w-xl">
            {[
              { label: "Students", value: fmtNum(activeStudents.length), onClick: () => setActiveModule("students") },
              { label: "Collected today", value: fmtRs(todayFeeCollection).replace("Rs. ", ""), onClick: () => setActiveModule("fees") },
              { label: "Attendance", value: attendanceMarked ? `${todayAttendancePct}%` : "—", onClick: () => setActiveModule("attendance") },
            ].map((c, i) => (
              <button
                key={c.label}
                onClick={c.onClick}
                style={{ animationDelay: `${i * 70}ms` }}
                className="fade-in rounded-xl bg-white/10 backdrop-blur-md ring-1 ring-white/20 px-3 py-2 text-left transition-all duration-200 hover:bg-white/18 hover:ring-white/35 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/65">{c.label}</p>
                <p className="text-lg font-bold tabular-nums tracking-tight leading-tight">{c.value}</p>
              </button>
            ))}
          </div>

          {/* One-tap actions on mobile (hero-side actions are md+) */}
          <div className="md:hidden mt-3 grid grid-cols-2 gap-2">
            {QUICK_ACTIONS.map(action => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  onClick={() => setActiveModule(action.module)}
                  className="flex items-center gap-2 px-3 h-10 rounded-xl text-xs font-semibold bg-white/10 backdrop-blur-md ring-1 ring-white/20 active:scale-[0.98] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {action.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ═══ KPI Strip — spotlight cards with tinted shadows ═══ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((kpi, i) => {
          const isDanger = kpi.tone === "danger";
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={kpi.onClick}
              style={{ animationDelay: `${i * 60}ms` }}
              className="fade-in group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-2xl"
            >
              <div className={cn(
                "relative rounded-2xl bg-card p-4 ring-1 ring-border/50 transition-all duration-300",
                "shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.06),0_6px_20px_-8px_oklch(0.50_0.09_175_/_0.14)]",
                "hover:shadow-[0_2px_4px_oklch(0.50_0.09_175_/_0.08),0_14px_32px_-10px_oklch(0.50_0.09_175_/_0.22)] hover:-translate-y-1",
                "active:translate-y-0 active:scale-[0.99]",
                isDanger && "ring-destructive/20"
              )}>
                {/* top hairline accent */}
                <div className={cn(
                  "absolute inset-x-6 top-0 h-px rounded-full",
                  isDanger
                    ? "bg-gradient-to-r from-transparent via-destructive/50 to-transparent"
                    : "bg-gradient-to-r from-transparent via-primary/40 to-transparent"
                )} />
                <div className="flex items-start justify-between mb-2.5">
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3",
                    kpi.iconColor
                  )}>
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  {kpi.trend && (
                    <span className={cn(
                      "inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-md",
                      kpi.trend.isUp ? "text-emerald-600 bg-emerald-500/10" : "text-red-600 bg-red-500/10"
                    )}>
                      {kpi.trend.isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                      {kpi.trend.value}%
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{kpi.label}</p>
                <p className={cn(
                  "mt-1 font-bold tabular-nums leading-none text-[27px] tracking-tight",
                  isDanger ? "text-destructive" : "text-foreground"
                )}>
                  {kpi.value}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground truncate">{kpi.meta}</p>
                  {isDanger && kpi.action && (
                    <span className="text-[11px] font-semibold text-destructive shrink-0 inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      {kpi.action}<ArrowRight className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ═══ Charts Row 1 — Fee Collection (bar, 2/3) + Attendance Donut (1/3) ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Fee Collection Bar Chart */}
        <Card className="lg:col-span-2 border-0 ring-1 ring-border/50 shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.05),0_6px_18px_-8px_oklch(0.50_0.09_175_/_0.12)] py-0 gap-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Fee Collection</h3>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">Last 6 months</span>
                {hasAnyCollection && (
                  <span className="hidden sm:inline-flex items-center gap-1 ml-1 text-[10px] text-muted-foreground">
                    <span className="w-2 h-2 rounded-sm bg-primary inline-block" />Current
                    <span className="w-2 h-2 rounded-sm bg-primary/40 inline-block ml-2" />History
                  </span>
                )}
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground hover:text-foreground px-2" onClick={() => setActiveModule("analytics")}>
                Analytics<ArrowRight className="w-3 h-3 ml-1" />
              </Button>
            </div>
            <div className="relative h-[160px]">
              {hasAnyCollection ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={feeTrend} barCategoryGap="34%" margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                    <defs>
                      <linearGradient id="barCurrent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="oklch(0.58 0.11 175)" />
                        <stop offset="100%" stopColor="oklch(0.46 0.08 175)" />
                      </linearGradient>
                      <linearGradient id="barHistory" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="oklch(0.50 0.09 175 / 0.55)" />
                        <stop offset="100%" stopColor="oklch(0.50 0.09 175 / 0.30)" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.012 95)" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "oklch(0.55 0.015 200)" }} tickLine={false} axisLine={false} tickMargin={6} />
                    <YAxis tick={{ fontSize: 11, fill: "oklch(0.55 0.015 200)" }} tickLine={false} axisLine={false} width={42} ticks={yTicks} tickFormatter={(v: number) => v === 0 ? "0" : `${v / 1000}K`} />
                    <Tooltip cursor={{ fill: "oklch(0.50 0.09 175 / 0.06)" }} contentStyle={{ background: "oklch(0.99 0.005 95)", border: "1px solid oklch(0.88 0.015 95)", borderRadius: 10, fontSize: 12, boxShadow: "0 8px 24px -6px oklch(0.50 0.09 175 / 0.25)", padding: "6px 10px" }} formatter={(v: number) => [fmtRs(v), "Collected"]} />
                    <Bar dataKey="collected" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {feeTrend.map((d, i) => (
                        <Cell key={i} fill={d.collected > 0 ? (d.isCurrent ? "url(#barCurrent)" : "url(#barHistory)") : "oklch(0.50 0.09 175 / 0.08)"} />
                      ))}
                      <LabelList dataKey="collected" position="top" formatter={(v: number) => v > 0 ? `${Math.round(v / 1000)}K` : ""} style={{ fontSize: 10, fill: "oklch(0.45 0.015 200)", fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-2">
                    <BarChart3 className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-semibold">No collections yet</p>
                  <Button size="sm" className="mt-2 h-8" onClick={() => setActiveModule("fees")}>
                    <Receipt className="w-3.5 h-3.5 mr-1.5" />Collect first fee
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Attendance Donut Chart */}
        <Card className="border-0 ring-1 ring-border/50 shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.05),0_6px_18px_-8px_oklch(0.50_0.09_175_/_0.12)] py-0 gap-0">
          <CardContent className="p-4 h-full flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Attendance</h3>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground hover:text-foreground px-2" onClick={() => setActiveModule("attendance")}>
                Details<ArrowRight className="w-3 h-3 ml-1" />
              </Button>
            </div>
            {attendanceMarked && attendanceData.length > 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center">
                <div className="relative h-[120px] w-[120px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart innerRadius="60%" outerRadius="100%" data={attendanceData} startAngle={90} endAngle={-270}>
                      <PolarAngleAxis type="number" domain={[0, todayAttEligible]} tick={false} />
                      <RadialBar background={{ fill: "oklch(0.94 0.01 95)" }} dataKey="value" cornerRadius={8} />
                    </RadialBarChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-2xl font-bold tabular-nums">{todayAttendancePct}%</p>
                    <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Present</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-2 text-[10px]">
                  {attendanceData.map(d => (
                    <span key={d.name} className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm" style={{ background: d.fill }} />
                      {d.name}: <strong className="tabular-nums">{d.value}</strong>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-2">
                  <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                </div>
                <p className="text-sm font-semibold">Not marked yet</p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-[160px]">Mark today's attendance to see the breakdown.</p>
                <Button variant="outline" size="sm" className="mt-2 h-8" onClick={() => setActiveModule("attendance")}>
                  Mark now<ArrowRight className="w-3 h-3 ml-1" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ═══ Charts Row 2 — Student Growth (area, 2/3) + Today's Schedule (1/3) ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Student Growth Area Chart */}
        <Card className="lg:col-span-2 border-0 ring-1 ring-border/50 shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.05),0_6px_18px_-8px_oklch(0.50_0.09_175_/_0.12)] py-0 gap-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Student Growth</h3>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">Last 6 months</span>
                {studentGrowth[5]?.new > 0 && (
                  <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                    <ArrowUpRight className="w-3 h-3" />{studentGrowth[5].new} new
                  </span>
                )}
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground hover:text-foreground px-2" onClick={() => setActiveModule("analytics")}>
                Analytics<ArrowRight className="w-3 h-3 ml-1" />
              </Button>
            </div>
            <div className="relative h-[120px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={studentGrowth} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                  <defs>
                    <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="oklch(0.50 0.09 175)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="oklch(0.50 0.09 175)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.012 95)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "oklch(0.55 0.015 200)" }} tickLine={false} axisLine={false} tickMargin={6} />
                  <YAxis tick={{ fontSize: 11, fill: "oklch(0.55 0.015 200)" }} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "oklch(0.99 0.005 95)", border: "1px solid oklch(0.88 0.015 95)", borderRadius: 10, fontSize: 12, boxShadow: "0 8px 24px -6px oklch(0.50 0.09 175 / 0.25)" }} formatter={(v: number) => [`${v} students`, "Total"]} />
                  <Area type="monotone" dataKey="total" stroke="oklch(0.50 0.09 175)" strokeWidth={2.5} fill="url(#totalGrad)" name="Total Students" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Today's Schedule */}
        <Card className="border-0 ring-1 ring-border/50 shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.05),0_6px_18px_-8px_oklch(0.50_0.09_175_/_0.12)] py-0 gap-0">
          <CardContent className="p-4 h-full flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Schedule</h3>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground hover:text-foreground px-2" onClick={() => setActiveModule("timetable")}>
                Full<ArrowRight className="w-3 h-3 ml-1" />
              </Button>
            </div>
            {TODAY_SCHEDULE.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mb-2">
                  <CalendarClock className="w-4 h-4 text-muted-foreground" />
                </div>
                <p className="text-xs font-semibold">No classes today</p>
                <p className="text-[10px] text-muted-foreground mt-1 max-w-[140px]">Set up your weekly timetable.</p>
                <Button variant="outline" size="sm" className="mt-2 h-7 text-[11px]" onClick={() => setActiveModule("timetable")}>
                  Set up<ArrowRight className="w-3 h-3 ml-1" />
                </Button>
              </div>
            ) : (
              <div className="flex-1 space-y-1 overflow-y-auto max-h-[120px] pr-1">
                {TODAY_SCHEDULE.map((s, i) => {
                  const st = SCHEDULE_STATUS[s.status] || SCHEDULE_STATUS.upcoming;
                  return (
                    <div key={i} className={cn("flex items-center gap-2 p-1.5 rounded-lg transition-colors", s.status === "in-progress" ? "bg-primary/5" : "hover:bg-muted/40")}>
                      <div className={cn("w-1 h-7 rounded-full shrink-0", st.dot)} />
                      <div className="text-center shrink-0 w-10">
                        <p className="text-[9px] text-muted-foreground tabular-nums">{s.time}</p>
                        <p className={cn("text-[10px] font-bold", st.tone)}>{s.period}</p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{s.subject}</p>
                        <p className="text-[9px] text-muted-foreground truncate">{s.teacher} · {s.room}</p>
                      </div>
                      <span className={cn("text-[9px] font-semibold shrink-0", st.tone)}>{st.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ═══ Row 3 — Recent Activity (full width) ═══ */}
      <Card className="border-0 ring-1 ring-border/50 shadow-[0_1px_2px_oklch(0.50_0.09_175_/_0.05),0_6px_18px_-8px_oklch(0.50_0.09_175_/_0.12)] py-0 gap-0">
        <CardContent className="p-4 h-full flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <ActivityIcon className="w-4 h-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold">Recent Activity</h3>
            </div>
            <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground hover:text-foreground px-2" onClick={() => setActiveModule("reports")}>
              View all<ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </div>
          {activities.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-2">
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mb-2">
                <ActivityIcon className="w-4 h-4 text-muted-foreground" />
              </div>
              <p className="text-xs font-semibold">No activity yet</p>
              <p className="text-[11px] text-muted-foreground mt-1 max-w-xs">Actions will appear here as they happen.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
              {activities.slice(0, 6).map(act => {
                const { Icon, tone } = ACTIVITY_TONE[act.type] || ACTIVITY_TONE.system;
                return (
                  <div key={act.id} className="flex items-start gap-2.5 p-1.5 rounded-lg hover:bg-muted/40 transition-colors">
                    <div className={cn("w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-muted")}>
                      <Icon className={cn("w-3.5 h-3.5", tone)} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{act.action}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{act.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] text-muted-foreground tabular-nums">{act.timestamp.split(" ")[1] ?? ""}</p>
                      <p className="text-[10px] text-muted-foreground/70">{act.user.split(" ")[0]}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
