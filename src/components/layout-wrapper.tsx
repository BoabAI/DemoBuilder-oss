"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPlayground = pathname?.startsWith("/projects");

  return (
    <>
      {!isPlayground && <SiteHeader />}
      <main className={isPlayground ? "h-screen flex flex-col" : "flex-1"}>
        {children}
      </main>
      {!isPlayground && <SiteFooter />}
    </>
  );
}





