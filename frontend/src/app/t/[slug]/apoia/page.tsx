import type { Metadata } from "next";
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
import { AcoesApoia, FormUploadApoia } from "@/components/apoia/formularios";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";

export const metadata: Metadata = { title: "Apoia" };

type Parametros = Promise<{ slug: string }>;

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const [lista, diag] = await Promise.all([
    chamarApi<{ arquivos?: unknown[]; results?: unknown[] } | unknown[]>(
      "/api/crm/fhub-apoia/list/",
      {
        token,
        empresa: slug,
      },
    ),
    chamarApi<Record<string, unknown>>("/api/crm/fhub-apoia/diagnostico/", {
      token,
      empresa: slug,
    }),
  ]);

  if (!lista.ok) {
    if (lista.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (lista.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dadosLista = lista.dados as { arquivos?: unknown[]; results?: unknown[] };
  const itens = Array.isArray(lista.dados)
    ? (lista.dados as Array<Record<string, unknown>>)
    : (((dadosLista.arquivos ?? dadosLista.results) || []) as Array<Record<string, unknown>>);

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Apoia
      </h1>
      {diag.ok ? (
        <dl className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(diag.dados)
            .filter(([, v]) => typeof v === "number" || typeof v === "string")
            .slice(0, 6)
            .map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-card px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k.replaceAll("_", " ")}</dt>
                <dd className="mt-0.5 text-base font-semibold">{String(v)}</dd>
              </div>
            ))}
        </dl>
      ) : null}
      <FormUploadApoia slug={slug} />
      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum arquivo no Apoia.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Arquivo</Th>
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
                    {String(obj.titulo ?? obj.nome_original ?? `Arquivo #${obj.id ?? i + 1}`)}
                  </Td>
                  <Td>
                    <BadgeStatus>
                      {String(obj.ativo === false ? "Inativo" : (obj.categoria ?? "—"))}
                    </BadgeStatus>
                  </Td>
                  <Td>{obj.id != null ? <AcoesApoia slug={slug} id={String(obj.id)} /> : null}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}

export default function PaginaApoia({ params }: { params: Parametros }) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
