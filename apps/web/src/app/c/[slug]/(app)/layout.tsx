import type { ReactNode } from "react";
import { ChurchHeader } from "@/features/church/components/church-header";
import { ChurchTabBar } from "@/features/church/components/church-tab-bar";

/**
 * Church pages with the church's header, and a tab bar along the bottom on phones
 * and tablets (padding keeps it off the page's last lines). The live room has neither.
 */
export default function ChurchAppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ChurchHeader />
      <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      <ChurchTabBar />
    </>
  );
}
