import { Suspense } from "react";

import { AbasDeCadastros } from "@/components/cadastros/abas";
import { CASCA_OPERACAO } from "@/components/ui/barra-filtros";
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
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Cadastros
      </h1>
      <Suspense fallback={<Skeleton className="h-control-compact" />}>
        <Abas params={params} />
      </Suspense>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
    </div>
  );
}
