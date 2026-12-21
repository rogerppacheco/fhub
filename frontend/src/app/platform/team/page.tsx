import type { Metadata } from "next";
import { Suspense } from "react";

import { PainelEquipe } from "@/components/platform/painel-equipe";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarEquipePlataforma } from "@/lib/platform-api";
import { exigirPlataforma } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Equipe Interna · Control Plane",
};

async function ConteudoEquipe() {
  await exigirPlataforma({ somenteAdmin: true });
  const { equipe, erro } = await carregarEquipePlataforma();

  return <PainelEquipe equipe={equipe} erroCarregamento={erro} />;
}

export default function PlatformTeamPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
      <ConteudoEquipe />
    </Suspense>
  );
}
