import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { AccountNav } from "@/features/auth/components/account-nav";

/** Every page except the live room shares this header. */
export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader account={<AccountNav />} />
      {children}
    </>
  );
}
