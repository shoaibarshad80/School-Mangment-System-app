// ═══════════════════════════════════════════════════════════════
// School website settings — powers every school's public website
// at /site/<slug>.
//
// Every school that buys the SaaS gets its own branded public
// website. Content is stored in the tenant's app_state under the
// `website` key and edited from the admin panel's Website module.
// Anything not set falls back to sensible defaults derived from the
// school record, so a brand-new school already has a working site.
// ═══════════════════════════════════════════════════════════════

import { loadTenantCollection, saveTenantCollection } from "./tenant";

export type WebsiteAccent = "indigo" | "emerald" | "rose" | "amber" | "sky" | "violet";

export interface WebsiteSettings {
  tagline: string;
  motto: string;
  about: string;
  principalMessage: string;
  principalName: string;
  phone: string;
  email: string;
  address: string;
  established: string;
  facilities: string[];
  accent: WebsiteAccent;
  showFees: boolean;
}

/** Accent palettes for the public site (static Tailwind classes). */
export const ACCENTS: Record<WebsiteAccent, {
  label: string;
  heroGradient: string;
  badge: string;
  button: string;
  text: string;
  softBg: string;
  ring: string;
}> = {
  indigo:  { label: "Indigo",  heroGradient: "from-[oklch(0.30_0.07_275)] via-[oklch(0.36_0.08_270)] to-[oklch(0.26_0.06_280)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.30_0.07_275)] hover:bg-white/90", text: "text-indigo-600", softBg: "bg-indigo-500/10", ring: "ring-indigo-500/30" },
  emerald: { label: "Emerald", heroGradient: "from-[oklch(0.32_0.06_165)] via-[oklch(0.38_0.07_162)] to-[oklch(0.27_0.05_170)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.32_0.06_165)] hover:bg-white/90", text: "text-emerald-600", softBg: "bg-emerald-500/10", ring: "ring-emerald-500/30" },
  rose:    { label: "Rose",    heroGradient: "from-[oklch(0.34_0.08_15)] via-[oklch(0.40_0.09_18)] to-[oklch(0.28_0.07_20)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.34_0.08_15)] hover:bg-white/90", text: "text-rose-600", softBg: "bg-rose-500/10", ring: "ring-rose-500/30" },
  amber:   { label: "Amber",   heroGradient: "from-[oklch(0.36_0.08_60)] via-[oklch(0.42_0.09_62)] to-[oklch(0.30_0.07_58)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.36_0.08_60)] hover:bg-white/90", text: "text-amber-600", softBg: "bg-amber-500/10", ring: "ring-amber-500/30" },
  sky:     { label: "Sky",     heroGradient: "from-[oklch(0.32_0.08_240)] via-[oklch(0.38_0.09_235)] to-[oklch(0.27_0.07_245)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.32_0.08_240)] hover:bg-white/90", text: "text-sky-600", softBg: "bg-sky-500/10", ring: "ring-sky-500/30" },
  violet:  { label: "Violet",  heroGradient: "from-[oklch(0.32_0.09_300)] via-[oklch(0.38_0.10_295)] to-[oklch(0.26_0.08_305)]", badge: "bg-white/10 text-white ring-1 ring-white/20", button: "bg-white text-[oklch(0.32_0.09_300)] hover:bg-white/90", text: "text-violet-600", softBg: "bg-violet-500/10", ring: "ring-violet-500/30" },
};

export function isWebsiteAccent(v: any): v is WebsiteAccent {
  return typeof v === "string" && v in ACCENTS;
}

/** Defaults derived from the school record — used when nothing is set. */
export function defaultWebsiteSettings(schoolName: string, schoolInfo?: any): WebsiteSettings {
  return {
    tagline: schoolInfo?.tagline || "A caring place to learn and grow",
    motto: "Learn · Lead · Serve",
    about:
      `${schoolName} provides a safe, caring and stimulating environment where children ` +
      `build strong foundations in academics, character and confidence. Our teachers know ` +
      `every student by name, and our curriculum blends strong academics with sports, ` +
      `technology and values.`,
    principalMessage:
      `Welcome to ${schoolName}. We believe every child can succeed when they are known, ` +
      `supported and challenged. Our doors are always open to parents — come visit us and ` +
      `see the school in action.`,
    principalName: "The Principal",
    phone: schoolInfo?.phone || "",
    email: schoolInfo?.email || "",
    address: schoolInfo?.address || "",
    established: "",
    facilities: ["Experienced Teachers", "Small Class Sizes", "Library", "Sports & Activities", "Parent–Teacher Meetings", "Safe Campus"],
    accent: "indigo",
    showFees: true,
  };
}

/** Load a school's website settings, merged over the defaults. */
export function loadWebsiteSettings(tenantId: string, schoolName: string): WebsiteSettings {
  const base = defaultWebsiteSettings(schoolName);
  try {
    const raw = loadTenantCollection<Partial<WebsiteSettings> | null>(tenantId, "website", null);
    if (!raw || typeof raw !== "object") return base;
    return {
      ...base,
      ...raw,
      facilities: Array.isArray(raw.facilities) && raw.facilities.length > 0 ? raw.facilities : base.facilities,
      accent: isWebsiteAccent(raw.accent) ? raw.accent : base.accent,
      showFees: typeof raw.showFees === "boolean" ? raw.showFees : base.showFees,
    };
  } catch {
    return base;
  }
}

/** Persist a school's website settings (admin panel → Website module). */
export function saveWebsiteSettings(tenantId: string, settings: WebsiteSettings): boolean {
  return saveTenantCollection(tenantId, "website", settings);
}
