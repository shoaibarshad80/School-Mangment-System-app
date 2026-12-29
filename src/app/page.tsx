// Root "/" — the public marketing website lives here (task: SaaS website).
// TEMPORARY: forward to the school app until the landing page lands.

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function RootPage() {
  redirect("/school");
}
