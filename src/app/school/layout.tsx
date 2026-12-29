// /school layout — gate for the school administration app.

import { AuthGuard } from "@/components/sms/AuthGuard";

export const dynamic = "force-dynamic";

export default function SchoolLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard>{children}</AuthGuard>;
}
