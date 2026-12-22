import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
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
import { AcoesLogOsab, FormUploadImportacao } from "@/components/importacoes/form-upload";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Importações" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const TIPOS = [
  { valor: "dfv", rotulo: "DFV", logs: "/api/crm/logs-dfv/" },
  { valor: "gdp", rotulo: "GDP", logs: "/api/crm/logs-importacao-gdp/" },
  { valor: "mapa", rotulo: "Mapa/KML", logs: "" },
  { valor: "osab", rotulo: "OSAB", logs: "/api/crm/logs-osab/" },
  { valor: "churn", rotulo: "Churn", logs: "/api/bonus-m10/logs-importacao-churn/" },
  { valor: "ciclo", rotulo: "Ciclo pagamento", logs: "" },
  { valor: "legado", rotulo: "Legado", logs: "/api/crm/logs-legado/" },
  { valor: "agendamento", rotulo: "Agendamento", logs: "/api/crm/logs-agendamento/" },
  { valor: "recompra", rotulo: "Recompra", logs: "/api/crm/logs-recompra/" },
  { valor: "fpd", rotulo: "FPD", logs: "/api/bonus-m10/logs-importacao-fpd/" },
  { valor: "cnpj", rotulo: "CNPJ", logs: "/api/crm/logs-importacao-cnpj/" },
] as const;

const VALIDACOES = [
  { valor: "fpd", rotulo: "FPD" },
  { valor: "osab", rotulo: "OSAB" },
  { valor: "agendamento", rotulo: "Agendamento" },
  { valor: "legado", rotulo: "Legado" },
  { valor: "dfv", rotulo: "DFV" },
  { valor: "recompra", rotulo: "Recompra" },
  { valor: "churn", rotulo: "Churn" },
] as const;

type Tipo = (typeof TIPOS)[number]["valor"];
type Aba = "processos" | "validacoes";

function tipoValido(v: unknown): Tipo {
  const s = Array.isArray(v) ? v[0] : v;
  if (TIPOS.some((t) => t.valor === s)) return s as Tipo;
  return "osab";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "validacoes" ? "validacoes" : "processos";
  const tipo = tipoValido(busca.tipo);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "validacoes") {
    return (
      <Shell slug={slug} aba={aba} tipo={tipo} tipoInformado={busca.tipo != null}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {VALIDACOES.map((v) => (
            <Link
              key={v.valor}
              href={`/t/${slug}/importacoes?aba=validacoes&tipo=${v.valor}`}
              className={cn(
                "rounded-lg border p-3 text-sm transition-colors",
                tipo === v.valor
                  ? "border-foreground bg-card"
                  : "border-border bg-card hover:border-foreground/40",
              )}
            >
              <p className="font-medium">Validação {v.rotulo}</p>
              <p className="mt-1 text-muted-foreground">
                Monitore logs e inconsistências via o processo {v.rotulo}.
              </p>
            </Link>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Selecione um card e use a aba Processos do mesmo tipo para upload e histórico detalhado.
        </p>
        <Link
          href={`/t/${slug}/importacoes?tipo=${tipo}`}
          className="text-sm font-medium underline underline-offset-4"
        >
          Ir ao processo {TIPOS.find((t) => t.valor === tipo)?.rotulo ?? tipo}
        </Link>
      </Shell>
    );
  }

  const conf = TIPOS.find((t) => t.valor === tipo)!;
  let logs: Array<Record<string, unknown>> = [];
  if (conf.logs) {
    const resposta = await chamarApi<{ logs?: unknown[]; results?: unknown[] } | unknown[]>(
      conf.logs,
      {
        token,
        empresa: slug,
        tempoLimiteMs: 60_000,
      },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    } else {
      const dados = resposta.dados as { logs?: unknown[]; results?: unknown[] };
      logs = Array.isArray(resposta.dados)
        ? (resposta.dados as Array<Record<string, unknown>>)
        : (((dados.logs ?? dados.results) || []) as Array<Record<string, unknown>>);
    }
  }

  return (
    <Shell slug={slug} aba={aba} tipo={tipo} tipoInformado={busca.tipo != null}>
      <FormUploadImportacao slug={slug} tipo={tipo} rotulo={conf.rotulo} />
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <h2 className="shrink-0 text-sm font-semibold">Histórico recente — {conf.rotulo}</h2>
        {logs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {conf.logs
              ? "Nenhum log listado para este tipo."
              : "Este tipo não expõe lista de logs dedicada; o resultado vem na resposta do upload."}
          </p>
        ) : (
          <AreaTabela>
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Arquivo</Th>
                  <Th>Status</Th>
                  <Th>Início</Th>
                  {tipo === "osab" ? (
                    <Th>
                      <span className="sr-only">Ações</span>
                    </Th>
                  ) : null}
                </tr>
              </CabecalhoTabela>
              <tbody>
                {logs.slice(0, 50).map((obj, i) => (
                  <LinhaTabela key={String(obj.id ?? i)}>
                    <Td className="font-medium">
                      {String(obj.nome_arquivo ?? obj.arquivo ?? `Log #${obj.id ?? i + 1}`)}
                    </Td>
                    <Td>
                      <BadgeStatus>{String(obj.status ?? "—")}</BadgeStatus>
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {String(obj.iniciado_em ?? obj.criado_em ?? "")}
                    </Td>
                    {tipo === "osab" ? (
                      <Td>
                        {obj.id != null ? <AcoesLogOsab slug={slug} id={String(obj.id)} /> : null}
                      </Td>
                    ) : null}
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        )}
      </div>
    </Shell>
  );
}

function Shell({
  slug,
  aba,
  tipo,
  tipoInformado,
  children,
}: {
  slug: string;
  aba: Aba;
  tipo: Tipo;
  tipoInformado: boolean;
  children: ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Importações
      </h1>
      <nav className="shrink-0">
        <div className="flex gap-1 border-b border-border">
          {(
            [
              { valor: "processos" as const, rotulo: "Processos de Importação" },
              { valor: "validacoes" as const, rotulo: "Validações e Monitoramento" },
            ] as const
          ).map(({ valor, rotulo }) => {
            const href =
              valor === "processos"
                ? `/t/${slug}/importacoes?tipo=${tipo}`
                : `/t/${slug}/importacoes?aba=validacoes&tipo=${tipo}`;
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
      {aba === "processos" ? (
        <BarraFiltros ativos={tipoInformado && tipo !== "osab" ? 1 : 0}>
          <div className="flex flex-wrap gap-1.5">
            {TIPOS.map((t) => (
              <Link
                key={t.valor}
                href={`/t/${slug}/importacoes?tipo=${t.valor}`}
                className={cn(
                  "inline-flex h-control-compact items-center rounded-md border px-2.5 text-xs font-medium",
                  tipo === t.valor
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {t.rotulo}
              </Link>
            ))}
          </div>
        </BarraFiltros>
      ) : (
        <BarraFiltros ativos={tipoInformado && tipo !== "osab" ? 1 : 0}>
          <div className="flex flex-wrap gap-1.5">
            {VALIDACOES.map((v) => (
              <Link
                key={v.valor}
                href={`/t/${slug}/importacoes?aba=validacoes&tipo=${v.valor}`}
                className={cn(
                  "inline-flex h-control-compact items-center rounded-md border px-2.5 text-xs font-medium",
                  tipo === v.valor
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {v.rotulo}
              </Link>
            ))}
          </div>
        </BarraFiltros>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">{children}</div>
    </div>
  );
}

export default function PaginaImportacoes({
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
