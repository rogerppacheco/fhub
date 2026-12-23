import type { Metadata } from "next";
import { Suspense } from "react";

import { PainelMeuPlano } from "@/components/billing/painel-meu-plano";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarMeuPlano } from "@/lib/billing-api";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Meu Plano & Faturas",
};

async function ConteudoMeuPlano({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkout?: string; aba?: string }>;
}) {
  const { slug } = await params;
  const { checkout, aba } = await searchParams;
  await exigirEmpresa(slug);

  const dados = await carregarMeuPlano(slug);
  if (!dados) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Não foi possível carregar os dados da assinatura agora. Atualize a página em instantes.
      </div>
    );
  }

  return (
    <PainelMeuPlano
      dados={dados}
      checkoutResultado={checkout}
      abaInicial={aba === "faturas" ? "faturas" : "assinatura"}
    />
  );
}

export default function MeuPlanoTenantPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkout?: string; aba?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      }
    >
      <ConteudoMeuPlano params={params} searchParams={searchParams} />
    </Suspense>
  );
}
