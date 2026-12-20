import type { ReactNode } from "react";
import { ChurchHeader } from "@/features/church/components/church-header";

/** Church pages with the church's header. The live room has no header. */
export default function ChurchAppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ChurchHeader />
      {children}
    </>
  );
}
