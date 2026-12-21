import { Suspense, type ReactNode } from "react";

import { BarraSuperior } from "@/components/barra-superior";
import { SidebarPlatform } from "@/components/platform/sidebar-platform";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirPlataforma } from "@/lib/sessao";

async function SidebarAutenticada() {
  const { papel } = await exigirPlataforma();
  return <SidebarPlatform papel={papel} />;
}

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <BarraSuperior>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-5 w-px bg-border" />
          <span className="text-sm font-semibold tracking-tight">Backoffice SaaS</span>
        </div>
      </BarraSuperior>
      <div className="flex flex-1 flex-col lg:flex-row">
        <Suspense
          fallback={
            <aside className="w-full border-b border-border bg-card p-3 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="mt-3 h-8 w-full" />
              <Skeleton className="mt-2 h-8 w-full" />
            </aside>
          }
        >
          <SidebarAutenticada />
        </Suspense>
        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
