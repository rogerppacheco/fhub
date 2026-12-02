import { ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { BarraSuperior } from "@/components/barra-superior";
import { NavegacaoCompacta, NavegacaoDaEmpresa } from "@/components/navegacao-da-empresa";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirEmpresa } from "@/lib/sessao";

type Parametros = LayoutProps<"/t/[slug]">["params"];

/** Empresa em que o usuário está operando; para quem tem outras, é o atalho da troca. */
async function EmpresaAtual({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  const temOutras = sessao.usuario.global || sessao.empresas.length > 1;

  const nome = <span className="truncate text-sm font-medium">{empresa.nome}</span>;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
      {temOutras ? (
        <Link
          href="/empresas"
          aria-label={`${empresa.nome} — trocar de empresa`}
          className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {nome}
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex min-w-0 px-2">{nome}</div>
      )}
    </div>
  );
}

async function Navegacao({ params, compacta }: { params: Parametros; compacta?: boolean }) {
  const { slug } = await params;
  return compacta ? <NavegacaoCompacta slug={slug} /> : <NavegacaoDaEmpresa slug={slug} />;
}

export default function LayoutDaEmpresa({ children, params }: LayoutProps<"/t/[slug]">) {
  return (
    <>
      <BarraSuperior>
        <Suspense fallback={<Skeleton className="ml-3 h-6 w-44" />}>
          <EmpresaAtual params={params} />
        </Suspense>
      </BarraSuperior>
      {/* Em telas estreitas o menu lateral some; as telas ficam nesta faixa. */}
      <div className="border-b border-border lg:hidden">
        <Suspense fallback={<Skeleton className="mx-4 my-2 h-8 w-56 sm:mx-8" />}>
          <Navegacao params={params} compacta />
        </Suspense>
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-border px-3 py-6 lg:block">
          <Suspense
            fallback={
              <div className="flex flex-col gap-2" aria-busy="true">
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
              </div>
            }
          >
            <Navegacao params={params} />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">{children}</main>
      </div>
    </>
  );
}
