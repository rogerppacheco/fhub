import type { Metadata } from "next";
import { Suspense } from "react";

import { PainelBillingPlataforma } from "@/components/platform/painel-billing";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarBillingPlataforma } from "@/lib/platform-api";
import { exigirPlataforma } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Faturamento & Stripe · Control Plane",
};

async function ConteudoBilling() {
  await exigirPlataforma({ somenteAdmin: true });
  const dados = await carregarBillingPlataforma();

  return (
    <PainelBillingPlataforma
      faturas={dados.faturas}
      webhooks={dados.webhooks}
      tenants={dados.tenants}
      planos={dados.planos}
      stripeStatus={dados.stripeStatus}
    />
  );
}

export default function PlatformBillingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
      <ConteudoBilling />
    </Suspense>
  );
}
