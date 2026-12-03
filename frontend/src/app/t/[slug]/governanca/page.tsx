import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelGovernanca } from "@/components/governanca/painel-governanca";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Governança" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const SECOES_LOCAIS = new Set(["robos-pap", "motivos", "feriados", "isencao-boleto"]);

const SECOES = [
  { valor: "robos-pap", rotulo: "Contas de Serviço (Robôs)" },
  { valor: "motivos", rotulo: "Motivos de Ausência" },
  { valor: "feriados", rotulo: "Feriados / Sazonalidade" },
  { valor: "isencao-boleto", rotulo: "Isenção Boleto por Volume" },
  { valor: "usuarios", rotulo: "Gestão de Usuários", caminho: "/usuarios" },
  { valor: "cadastros", rotulo: "Cadastros Gerais", caminho: "/cadastros" },
  { valor: "comissionamento", rotulo: "Comissionamento", caminho: "/comissao" },
  { valor: "performance", rotulo: "Painel de Performance", caminho: "/performance" },
  { valor: "presenca", rotulo: "Presença", caminho: "/presenca" },
] as const;

function listaDe(dados: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(dados)) return dados as Array<Record<string, unknown>>;
  if (dados && typeof dados === "object") {
    const r = (dados as { results?: unknown[] }).results;
    if (Array.isArray(r)) return r as Array<Record<string, unknown>>;
  }
  return [];
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const secaoRaw = Array.isArray(busca.secao) ? busca.secao[0] : busca.secao;
  const secao =
    typeof secaoRaw === "string" && SECOES_LOCAIS.has(secaoRaw) ? secaoRaw : "robos-pap";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const [pap, motivos, feriados, isencao] = await Promise.all([
    chamarApi("/api/contas-servico-pap/", { token, empresa: slug }),
    chamarApi("/api/presenca/motivos/", { token, empresa: slug }),
    chamarApi("/api/presenca/dias-nao-uteis/", { token, empresa: slug }),
    chamarApi("/api/crm/config-isencao-boleto-volume/", { token, empresa: slug }),
  ]);

  for (const r of [pap, motivos, feriados]) {
    if (!r.ok) {
      if (r.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (r.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <aside className="w-full shrink-0 space-y-1 lg:w-64">
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">Governança</h1>
        {SECOES.map((s) => {
          if ("caminho" in s && s.caminho) {
            return (
              <Link
                key={s.valor}
                href={`/t/${slug}${s.caminho}`}
                className="block rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {s.rotulo}
              </Link>
            );
          }
          return (
            <Link
              key={s.valor}
              href={`/t/${slug}/governanca?secao=${s.valor}`}
              aria-current={secao === s.valor ? "page" : undefined}
              className={cn(
                "block rounded-lg px-3 py-2 text-sm",
                secao === s.valor
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {s.rotulo}
            </Link>
          );
        })}
        <p className="pt-3 text-xs text-muted-foreground">
          Automação WPP, logins PAP/IA e campanhas globais: gap consciente (models Matriz).
        </p>
      </aside>

      <div className="min-w-0 flex-1">
        <PainelGovernanca
          slug={slug}
          secao={secao}
          contas={listaDe(pap.dados)}
          motivos={listaDe(motivos.dados)}
          feriados={listaDe(feriados.dados)}
          isencao={
            isencao.ok && isencao.dados && typeof isencao.dados === "object"
              ? (isencao.dados as Record<string, unknown>)
              : null
          }
        />
      </div>
    </div>
  );
}

export default function PaginaGovernanca({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
