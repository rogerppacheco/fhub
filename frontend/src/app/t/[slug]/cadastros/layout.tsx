import { Suspense } from "react";

import { AbasDeCadastros } from "@/components/cadastros/abas";
import { Skeleton } from "@/components/ui/skeleton";

type Parametros = LayoutProps<"/t/[slug]/cadastros">["params"];

async function Abas({ params }: { params: Parametros }) {
  const { slug } = await params;
  return <AbasDeCadastros slug={slug} />;
}

export default function LayoutDeCadastros({
  children,
  params,
}: LayoutProps<"/t/[slug]/cadastros">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Cadastros</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          O que a equipe escolhe ao registrar e acompanhar uma venda. Valem só para esta empresa.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-11" />}>
        <Abas params={params} />
      </Suspense>
      {children}
    </div>
  );
}
