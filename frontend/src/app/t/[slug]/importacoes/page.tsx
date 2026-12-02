import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Importações" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const TIPOS = [
  { valor: "osab", rotulo: "OSAB", caminho: "/api/crm/import/osab/" },
  { valor: "churn", rotulo: "Churn", caminho: "/api/crm/import/churn/" },
  { valor: "agendamento", rotulo: "Agendamento", caminho: "/api/crm/import/agendamento/" },
  { valor: "recompra", rotulo: "Recompra", caminho: "/api/crm/import/recompra/" },
  { valor: "legado", rotulo: "Legado", caminho: "/api/crm/import/legado/" },
  { valor: "ciclo", rotulo: "Ciclo pagamento", caminho: "/api/crm/import/ciclo-pagamento/" },
  { valor: "fpd", rotulo: "FPD", caminho: "/api/bonus-m10/importacoes-fpd/" },
  { valor: "cnpj", rotulo: "CNPJ", caminho: "/api/crm/importar-cnpj/" },
  { valor: "dfv", rotulo: "DFV", caminho: "/api/crm/importar-dfv/" },
  { valor: "gdp", rotulo: "GDP", caminho: "/api/crm/importar-gdp/" },
  { valor: "mapa", rotulo: "Mapa/KML", caminho: "/api/crm/importar-kml/" },
] as const;

type Tipo = (typeof TIPOS)[number]["valor"];

function tipoValido(v: unknown): Tipo {
  const s = Array.isArray(v) ? v[0] : v;
  if (TIPOS.some((t) => t.valor === s)) return s as Tipo;
  return "osab";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const tipo = tipoValido(busca.tipo);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const conf = TIPOS.find((t) => t.valor === tipo)!;
  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(conf.caminho, {
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    // alguns endpoints de import só aceitam POST — mostra card vazio sem falhar a central
    if (resposta.status === 405) {
      return (
        <Shell slug={slug} tipo={tipo}>
          <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Tipo {conf.rotulo}: envio via upload (POST). Use a API dedicada ou o fluxo legado de importação.
          </p>
        </Shell>
      );
    }
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);

  return (
    <Shell slug={slug} tipo={tipo}>
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma importação {conf.rotulo} listada.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((obj, i) => (
            <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
              <span className="font-medium">
                {String(
                  obj.numero_pedido ??
                    obj.pedido ??
                    obj.arquivo ??
                    obj.nome ??
                    obj.mes_referencia ??
                    `Importação #${obj.id ?? i + 1}`,
                )}
              </span>
              <span className="text-muted-foreground">
                {String(obj.status ?? obj.criado_em ?? obj.data ?? "—")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}

function Shell({
  slug,
  tipo,
  children,
}: {
  slug: string;
  tipo: Tipo;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Importações</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Central de importações (OSAB, Churn, FPD, DFV, CNPJ e correlatas) desta empresa.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {TIPOS.map((t) => (
          <Link
            key={t.valor}
            href={`/t/${slug}/importacoes?tipo=${t.valor}`}
            className={cn(
              "rounded-2xl border px-4 py-3 text-sm font-medium transition-colors",
              tipo === t.valor
                ? "border-foreground bg-accent text-accent-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {t.rotulo}
          </Link>
        ))}
      </div>
      {children}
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
