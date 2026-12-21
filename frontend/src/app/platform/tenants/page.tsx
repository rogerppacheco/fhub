import type { Metadata } from "next";
import { Suspense } from "react";

import { PainelTenants } from "@/components/platform/painel-tenants";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarTenantsEPlanos } from "@/lib/platform-api";
import { exigirPlataforma } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Empresas · Control Plane",
};

async function ConteudoTenants() {
  const { papel } = await exigirPlataforma();
  const { tenants, planos } = await carregarTenantsEPlanos();

  return <PainelTenants tenants={tenants} planos={planos} papel={papel} />;
}

export default function PlatformTenantsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
      <ConteudoTenants />
    </Suspense>
  );
}
