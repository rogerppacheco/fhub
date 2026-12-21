import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem } from "@/components/aviso-de-listagem";
import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CockpitTenant } from "@/components/visao-geral/cockpit-tenant";
import { nomeDoStatus, papelDoUsuario } from "@/lib/modelos";
import { exigirEmpresa } from "@/lib/sessao";
import { obterVisaoGeralTenant } from "@/lib/visao-geral";

export const metadata: Metadata = {
  title: "Início",
};

type Parametros = PageProps<"/t/[slug]">["params"];

const TONS_DA_ASSINATURA: Record<string, TomDoSelo> = {
  active: "positivo",
  trial: "marca",
  pending_payment: "alerta",
  past_due: "alerta",
  canceled: "negativo",
};

function tomDaAssinatura(status: string | null): TomDoSelo {
  if (status === null) return "negativo";
  return TONS_DA_ASSINATURA[status] ?? "neutro";
}

async function VisaoGeral({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  const { usuario } = sessao;
  const primeiroNome = usuario.nome.split(" ")[0];
  const podeVerEquipe = Boolean(
    usuario.global ||
      (usuario.pode_ver_equipe !== undefined
        ? usuario.pode_ver_equipe
        : usuario.administra_empresa),
  );

  const resumo = empresa.acesso_liberado
    ? await obterVisaoGeralTenant(slug)
    : null;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-xs text-muted-foreground">Olá, {primeiroNome}</p>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="truncate text-lg font-semibold tracking-tight">{empresa.nome}</h1>
          <Badge tom={tomDaAssinatura(empresa.assinatura_status)}>
            Assinatura: {nomeDoStatus(empresa.assinatura_status)}
          </Badge>
          <Badge>{papelDoUsuario(usuario)}</Badge>
        </div>
      </div>

      {!empresa.acesso_liberado ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">A assinatura desta empresa não está ativa</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              Os módulos ficam indisponíveis até a regularização. Fale com quem administra a conta
              da empresa.
            </p>
          </div>
        </div>
      ) : resumo && resumo.ok ? (
        <CockpitTenant
          slug={slug}
          dadosIniciais={resumo.dados}
          podeVerEquipe={podeVerEquipe}
        />
      ) : resumo ? (
        <AvisoDeListagem motivo={resumo.motivo} />
      ) : null}
    </div>
  );
}

function Carregando() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Carregando painel inicial">
      <div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-2 h-6 w-64" />
      </div>
      <Skeleton className="h-16 rounded-lg" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-24 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-52 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function PaginaDaEmpresa({ params }: PageProps<"/t/[slug]">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoGeral params={params} />
    </Suspense>
  );
}
