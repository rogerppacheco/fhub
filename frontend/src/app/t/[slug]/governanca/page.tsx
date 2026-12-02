import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Governança" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const SECOES = [
  { valor: "robos-pap", rotulo: "Contas de Serviço (Robôs)" },
  { valor: "usuarios", rotulo: "Gestão de Usuários", caminho: "/usuarios" },
  { valor: "cadastros", rotulo: "Cadastros Gerais", caminho: "/cadastros" },
  { valor: "comissionamento", rotulo: "Comissionamento", caminho: "/comissao" },
  { valor: "performance", rotulo: "Painel de Performance", caminho: "/performance" },
  { valor: "presenca", rotulo: "Presença", caminho: "/presenca" },
] as const;

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const secaoRaw = Array.isArray(busca.secao) ? busca.secao[0] : busca.secao;
  const secao = typeof secaoRaw === "string" && secaoRaw ? secaoRaw : "robos-pap";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    "/api/contas-servico-pap/",
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);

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
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        <p className="text-sm text-muted-foreground">
          Contas PAP e atalhos de administração desta empresa.
        </p>
        {itens.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Nenhuma conta de serviço PAP cadastrada.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {itens.slice(0, 100).map((obj, i) => (
              <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-medium">
                  {String(obj.nome ?? obj.login ?? obj.username ?? `Conta #${obj.id ?? i + 1}`)}
                </span>
                <span className="text-muted-foreground">
                  {String(obj.ativo === false ? "Inativa" : obj.status ?? "Ativa")}
                </span>
              </li>
            ))}
          </ul>
        )}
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
