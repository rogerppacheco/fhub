import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AcoesApoia, BotaoEnviarApoia } from "@/components/apoia/formularios";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";

export const metadata: Metadata = { title: "Apoia" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<{ [key: string]: string | string[] | undefined }>;

type ItemApoia = {
  id: number | string;
  titulo?: string;
  nome_original?: string;
  categoria?: string;
  tipo_arquivo_display?: string;
  tamanho_formatado?: string;
  data_upload?: string | null;
  ativo?: boolean;
};

type RespostaListaApoia = {
  arquivos?: ItemApoia[];
  results?: ItemApoia[];
  total?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
};

type DiagnosticoApoia = {
  total_arquivos?: number;
  arquivos_ok?: number;
  total_com_problema?: number;
};

function primeiro(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const busca = primeiro(query.busca).trim();
  const paginaRaw = Number.parseInt(primeiro(query.page), 10);
  const pagina = Number.isFinite(paginaRaw) && paginaRaw > 0 ? paginaRaw : 1;
  const pageSize = 25;

  const qs = new URLSearchParams({ page: String(pagina), page_size: String(pageSize) });
  if (busca) qs.set("busca", busca);

  const [lista, diag] = await Promise.all([
    chamarApi<RespostaListaApoia | ItemApoia[]>(`/api/crm/fhub-apoia/list/?${qs.toString()}`, {
      token,
      empresa: slug,
    }),
    chamarApi<DiagnosticoApoia>("/api/crm/fhub-apoia/diagnostico/", {
      token,
      empresa: slug,
    }),
  ]);

  if (!lista.ok) {
    if (lista.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (lista.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dadosLista = Array.isArray(lista.dados) ? { arquivos: lista.dados } : lista.dados;
  const itens = (dadosLista.arquivos ?? dadosLista.results ?? []) as ItemApoia[];
  const total = typeof dadosLista.total === "number" ? dadosLista.total : itens.length;
  const totalPaginas = Math.max(
    1,
    typeof dadosLista.total_pages === "number" && dadosLista.total_pages > 0
      ? dadosLista.total_pages
      : Math.ceil(total / pageSize),
  );
  const paginaAtual = Math.min(pagina, totalPaginas);

  const totalArquivos = diag.ok && typeof diag.dados.total_arquivos === "number" ? diag.dados.total_arquivos : total;
  const arquivosOk = diag.ok && typeof diag.dados.arquivos_ok === "number" ? diag.dados.arquivos_ok : null;
  const comPendencia =
    diag.ok && typeof diag.dados.total_com_problema === "number" ? diag.dados.total_com_problema : null;

  const hrefPagina = (p: number) => {
    const sp = new URLSearchParams();
    if (busca) sp.set("busca", busca);
    if (p > 1) sp.set("page", String(p));
    const q = sp.toString();
    return q ? `/t/${slug}/apoia?${q}` : `/t/${slug}/apoia`;
  };

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Apoia</h1>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="rounded-md border border-border bg-card px-2 py-0.5">
              Arquivos: <strong className="text-foreground">{totalArquivos}</strong>
            </span>
            {arquivosOk !== null ? (
              <span className="rounded-md border border-border bg-card px-2 py-0.5">
                Disponíveis: <strong className="text-foreground">{arquivosOk}</strong>
              </span>
            ) : null}
            {comPendencia !== null && comPendencia > 0 ? (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                Indisponíveis: <strong>{comPendencia}</strong>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form action={`/t/${slug}/apoia`} method="get" className="flex items-center gap-1.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="busca"
                defaultValue={busca}
                placeholder="Buscar título ou categoria…"
                className="h-8 w-52 pl-8 text-xs sm:w-64"
              />
            </div>
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Buscar
            </Button>
            {busca ? (
              <Link
                href={`/t/${slug}/apoia`}
                className="inline-flex h-8 items-center rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                Limpar
              </Link>
            ) : null}
          </form>
          <BotaoEnviarApoia slug={slug} />
        </div>
      </header>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {busca ? "Nenhum arquivo encontrado para esta busca." : "Nenhum arquivo cadastrado no Apoia."}
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Arquivo</Th>
                <Th>Categoria</Th>
                <Th>Tamanho</Th>
                <Th>Enviado em</Th>
                <Th>Situação</Th>
                <Th className="text-right">Ações</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.map((obj, i) => {
                const ativo = obj.ativo !== false;
                const titulo = String(obj.titulo || obj.nome_original || `Arquivo #${obj.id ?? i + 1}`);
                return (
                  <LinhaTabela key={String(obj.id ?? i)}>
                    <Td className="font-medium">{titulo}</Td>
                    <Td className="text-muted-foreground">{obj.categoria || "—"}</Td>
                    <Td className="tabular-nums text-muted-foreground">{obj.tamanho_formatado || "—"}</Td>
                    <Td className="tabular-nums text-muted-foreground">{obj.data_upload || "—"}</Td>
                    <Td>
                      <BadgeStatus tom={ativo ? "positivo" : "neutro"}>
                        {ativo ? "Ativo" : "Inativo"}
                      </BadgeStatus>
                    </Td>
                    <Td>
                      {obj.id != null ? (
                        <AcoesApoia slug={slug} id={String(obj.id)} ativo={ativo} titulo={titulo} />
                      ) : null}
                    </Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      <footer className="flex shrink-0 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {total === 0
            ? "0 arquivos"
            : `Mostrando ${itens.length} de ${total} arquivo(s) · pág. ${paginaAtual}/${totalPaginas}`}
        </span>
        <div className="flex items-center gap-1.5">
          {paginaAtual > 1 ? (
            <Link
              href={hrefPagina(paginaAtual - 1)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Anterior
            </Link>
          ) : (
            <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Anterior
            </span>
          )}
          {paginaAtual < totalPaginas ? (
            <Link
              href={hrefPagina(paginaAtual + 1)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
            >
              Próxima
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
              Próxima
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}

export default function PaginaApoia({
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
