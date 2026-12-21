"use client";

import {
  Building2,
  CreditCard,
  LayoutDashboard,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { PlatformRole } from "@/lib/modelos";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  rotulo: string;
  icone: LucideIcon;
  somenteAdmin?: boolean;
};

const ITENS: NavItem[] = [
  { href: "/platform", rotulo: "Dashboard", icone: LayoutDashboard, somenteAdmin: true },
  { href: "/platform/tenants", rotulo: "Empresas (Tenants)", icone: Building2 },
  { href: "/platform/billing", rotulo: "Faturamento & Stripe", icone: CreditCard, somenteAdmin: true },
  { href: "/platform/team", rotulo: "Equipe Interna", icone: Users, somenteAdmin: true },
];

export function SidebarPlatform({ papel }: { papel: PlatformRole }) {
  const pathname = usePathname();
  const ehAdmin = papel === "PLATFORM_ADMIN";
  const visiveis = ITENS.filter((item) => !item.somenteAdmin || ehAdmin);

  return (
    <aside className="flex w-full flex-col border-b border-border bg-card lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ShieldCheck className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Fhub Control Plane</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {ehAdmin ? "Platform Admin" : "Platform Support"}
          </p>
        </div>
      </div>

      <nav
        aria-label="Navegação do Control Plane"
        className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible lg:p-3"
      >
        {visiveis.map((item) => {
          const ativa =
            item.href === "/platform"
              ? pathname === "/platform"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icone = item.icone;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativa ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                ativa
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icone className="size-4 shrink-0" aria-hidden="true" />
              {item.rotulo}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
