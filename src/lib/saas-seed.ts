// ═══════════════════════════════════════════════════════════════
// Starter data for freshly onboarded schools.
//
// A brand-new school used to open on an empty workspace. Seeding a
// sensible class list + subjects makes the very first minutes useful:
// the admission form shows real classes, fee collection has amounts,
// the teacher portal's class filter works.
//
// Only runs when the tenant has NO classes key yet — never overwrites
// a school that already synced its own data.
// ═══════════════════════════════════════════════════════════════

import { loadTenantCollection, saveTenantCollection } from "./tenant";

export const STARTER_CLASSES = [
  { name: "Nursery", sections: ["A"], monthlyFee: 2000 },
  { name: "Prep", sections: ["A"], monthlyFee: 2200 },
  { name: "Grade 1", sections: ["A", "B"], monthlyFee: 2500 },
  { name: "Grade 2", sections: ["A", "B"], monthlyFee: 2500 },
  { name: "Grade 3", sections: ["A", "B"], monthlyFee: 2800 },
  { name: "Grade 4", sections: ["A"], monthlyFee: 2800 },
  { name: "Grade 5", sections: ["A"], monthlyFee: 3000 },
];

export const STARTER_SUBJECTS = ["English", "Mathematics", "Science", "Urdu", "Islamiat", "Social Studies"];

/** Seed starter classes/subjects for a tenant — idempotent, non-destructive. */
export function seedStarterData(tenantId: string): void {
  try {
    const classes = loadTenantCollection<any[]>(tenantId, "classes", null as any);
    if (!classes || (Array.isArray(classes) && classes.length === 0)) {
      saveTenantCollection(tenantId, "classes", STARTER_CLASSES);
    }
    const subjects = loadTenantCollection<any[]>(tenantId, "subjects", null as any);
    if (!subjects || (Array.isArray(subjects) && subjects.length === 0)) {
      saveTenantCollection(tenantId, "subjects", STARTER_SUBJECTS);
    }
  } catch (e) {
    console.error("[seedStarterData] failed:", e);
  }
}
