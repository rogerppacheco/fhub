import { ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { BarraSuperior } from "@/components/barra-superior";
import { ColunaLateral } from "@/components/coluna-lateral";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { NavegacaoCompacta, NavegacaoDaEmpresa } from "@/components/navegacao-da-empresa";
import { ProvedorSidebar } from "@/components/sidebar-contexto";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirEmpresa } from "@/lib/sessao";

type Parametros = LayoutProps<"/t/[slug]">["params"];

async function BannerImpersonation({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao } = await exigirEmpresa(slug);
  if (!sessao.impersonation?.ativo) return null;
  return <ImpersonationBanner info={sessao.impersonation} />;
}

/** Empresa em que o usuário está operando; para quem tem outras, é o atalho da troca. */
async function EmpresaAtual({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  const temOutras = sessao.usuario.global || sessao.empresas.length > 1;

  const nome = <span className="truncate text-sm font-medium">{empresa.nome}</span>;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
      {temOutras ? (
        <Link
          href="/empresas"
          aria-label={`${empresa.nome} — trocar de empresa`}
          className="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {nome}
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex min-w-0 px-2">{nome}</div>
      )}
    </div>
  );
}

async function Navegacao({ params, compacta }: { params: Parametros; compacta?: boolean }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  return compacta ? (
    <NavegacaoCompacta slug={slug} usuario={sessao.usuario} empresa={empresa} />
  ) : (
    <NavegacaoDaEmpresa slug={slug} usuario={sessao.usuario} empresa={empresa} />
  );
}

export default function LayoutDaEmpresa({ children, params }: LayoutProps<"/t/[slug]">) {
  return (
    <ProvedorSidebar>
      <div className="tema-empresa flex min-h-full flex-1 flex-col">
        <Suspense fallback={null}>
          <BannerImpersonation params={params} />
        </Suspense>
        <BarraSuperior comToggleSidebar>
          <Suspense fallback={<Skeleton className="ml-2 h-5 w-40" />}>
            <EmpresaAtual params={params} />
          </Suspense>
        </BarraSuperior>
        {/* Em telas estreitas o menu lateral some; as telas ficam nesta faixa. */}
        <div className="border-b border-border lg:hidden">
          <Suspense fallback={<Skeleton className="mx-3 my-1.5 h-7 w-48 sm:mx-4" />}>
            <Navegacao params={params} compacta />
          </Suspense>
        </div>
        <div className="flex w-full flex-1">
          <ColunaLateral>
            <Suspense
              fallback={
                <div className="flex flex-col gap-1.5" aria-busy="true">
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                </div>
              }
            >
              <Navegacao params={params} />
            </Suspense>
          </ColunaLateral>
          <main className="min-w-0 flex-1 px-4 py-4 sm:px-5">{children}</main>
        </div>
      </div>
    </ProvedorSidebar>
  );
}
