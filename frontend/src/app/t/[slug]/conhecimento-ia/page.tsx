import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  AcoesDoc,
  AcoesUrl,
  FormAddUrl,
  FormUploadDoc,
} from "@/components/conhecimento-ia/formularios";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Conhecimento IA" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "docs" | "urls";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "urls" ? "urls" : "docs";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const caminho =
    aba === "urls" ? "/api/crm/conhecimento-ia/urls/" : "/api/crm/conhecimento-ia/list/";
  const resposta = await chamarApi<
    { resultados?: unknown[]; results?: unknown[] } | unknown[]
  >(caminho, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const dados = resposta.dados as { resultados?: unknown[]; results?: unknown[] };
  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((dados.resultados ?? dados.results) || []) as Array<Record<string, unknown>>);

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Conhecimento IA
      </h1>
      <nav className="shrink-0">
        <div className="flex gap-1 border-b border-border">
          {(
            [
              { valor: "docs", rotulo: "Documentos" },
              { valor: "urls", rotulo: "URLs" },
            ] as const
          ).map(({ valor, rotulo }) => {
            const href =
              valor === "docs"
                ? `/t/${slug}/conhecimento-ia`
                : `/t/${slug}/conhecimento-ia?aba=${valor}`;
            return (
              <Link
                key={valor}
                href={href}
                aria-current={aba === valor ? "page" : undefined}
                className={cn(
                  CLASSE_ABA_OPERACAO,
                  aba === valor
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {rotulo}
              </Link>
            );
          })}
        </div>
      </nav>
      {aba === "docs" ? <FormUploadDoc slug={slug} /> : <FormAddUrl slug={slug} />}
      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {aba === "urls" ? "Nenhuma URL cadastrada." : "Nenhum documento na base."}
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>{aba === "urls" ? "URL" : "Documento"}</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.slice(0, 100).map((obj, i) => (
                <LinhaTabela key={String(obj.id ?? i)}>
                  <Td className="font-medium">
                    {String(obj.titulo ?? obj.url ?? obj.nome_original ?? `Item #${obj.id ?? i + 1}`)}
                  </Td>
                  <Td>
                    <BadgeStatus>
                      {String(obj.ativo === false ? "Inativo" : (obj.status ?? "—"))}
                    </BadgeStatus>
                  </Td>
                  <Td>
                    {obj.id != null ? (
                      aba === "urls" ? (
                        <AcoesUrl slug={slug} id={String(obj.id)} />
                      ) : (
                        <AcoesDoc slug={slug} id={String(obj.id)} />
                      )
                    ) : null}
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}

export default function PaginaConhecimentoIa({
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
