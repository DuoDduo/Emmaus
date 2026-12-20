import type { ReactNode } from "react";
import { AdminShell } from "@/features/church/components/admin-shell";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
