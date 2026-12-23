"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Search, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FaixaKpis, type ItemKpi } from "@/components/ui/faixa-kpis";
import { Input } from "@/components/ui/input";
import {
  agendarBoasVindas,
  enviarUmBoasVindas,
  salvarStatusBoasVindas,
  type EstadoAcaoBoasVindas,
} from "@/lib/acoes-boas-vindas";
import { formatarDataBr, formatarDataHoraBr } from "@/lib/datas";

const INICIAL: EstadoAcaoBoasVindas = {};

export function AcoesFilaBoasVindas({ slug, data }: { slug: string; data: string }) {
  const [, acaoAg, pendAg] = useActionState(
    async (prev: EstadoAcaoBoasVindas, fd: FormData) => {
      const r = await agendarBoasVindas(prev, fd);
      if (r.ok) toast.success(r.detalhe || "Fila de boas-vindas agendada.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );
  const [, acaoEnv, pendEnv] = useActionState(
    async (prev: EstadoAcaoBoasVindas, fd: FormData) => {
      const r = await enviarUmBoasVindas(prev, fd);
      if (r.ok) toast.success(r.detalhe || "Disparo individual executado.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );

  return (
    <div className="flex items-center gap-1.5">
      <form action={acaoAg} className="inline-flex">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="data" value={data} />
        <Button type="submit" tamanho="pequeno" disabled={pendAg}>
          {pendAg ? "Agendando…" : "Agendar fila"}
        </Button>
      </form>
      <form id="form-bv-enviar-um" action={acaoEnv} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="data" value={data} />
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" tamanho="pequeno" variante="contorno" disabled={pendEnv}>
            Ações
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            disabled={pendEnv}
            onSelect={() => {
              const f = document.getElementById("form-bv-enviar-um") as HTMLFormElement | null;
              f?.requestSubmit();
            }}
          >
            <Send aria-hidden="true" />
            {pendEnv ? "Enviando…" : "Enviar 1 agora"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

type Paginacao = {
  total: number;
  pagina: number;
  tamanhoPagina: number;
  totalPaginas: number;
};

type Props = {
  slug: string;
  aba: "instalacoes" | "retornos";
  data: string;
  busca: string;
  itens: Array<Record<string, unknown>>;
  statusOpcoes: Array<{ codigo: string; nome: string }>;
  filaStatus: Record<string, unknown> | null;
  resumoInstalacoes: { total: number; pendentes?: number; enviados?: number } | null;
  paginacao: Paginacao;
};

function nomeClienteDe(item: Record<string, unknown>): string {
  const bruto = item.cliente ?? item.cliente_nome;
  const texto = bruto != null ? String(bruto).trim() : "";
  if (texto && texto !== "-") return texto;
  return "Cliente sem nome";
}

function tomStatusBv(codigo: string, enviadoEm: unknown): "positivo" | "alerta" | "neutro" {
  const c = codigo.toUpperCase();
  if (c === "ENVIADO" || c === "CONFIRMADO" || c === "RESOLVIDO" || Boolean(enviadoEm)) {
    return "positivo";
  }
  if (c === "PENDENTE" || c === "AGUARDANDO") return "alerta";
  return "neutro";
}

function hrefBoasVindas(
  slug: string,
  params: { aba: "instalacoes" | "retornos"; data: string; q: string; page: number },
) {
  const sp = new URLSearchParams();
  if (params.aba === "retornos") sp.set("aba", "retornos");
  else if (params.data) sp.set("data", params.data);
  if (params.q) sp.set("q", params.q);
  if (params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/boas-vindas?${qs}` : `/t/${slug}/boas-vindas`;
}

export function PainelBoasVindas({
  slug,
  aba,
  data,
  busca,
  itens,
  statusOpcoes,
  filaStatus,
  resumoInstalacoes,
  paginacao,
}: Props) {
  const router = useRouter();
  const [termo, setTermo] = useState(busca);
  const [dataInput, setDataInput] = useState(data);
  const [pendNav, iniciarNav] = useTransition();

  const [, acaoSt, pendSt] = useActionState(
    async (prev: EstadoAcaoBoasVindas, fd: FormData) => {
      const r = await salvarStatusBoasVindas(prev, fd);
      if (r.ok) toast.success(r.detalhe || "Status de boas-vindas salvo.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );

  function filtrar(e: FormEvent) {
    e.preventDefault();
    iniciarNav(() => {
      router.push(
        hrefBoasVindas(slug, { aba, data: dataInput, q: termo.trim(), page: 1 }),
      );
    });
  }

  const pendentesInst = resumoInstalacoes?.pendentes ?? 0;
  const enviadosInst = resumoInstalacoes?.enviados ?? 0;
  const naFila = typeof filaStatus?.pendentes === "number" ? filaStatus.pendentes : 0;
  const errosFila =
    typeof filaStatus?.com_erro === "number"
      ? filaStatus.com_erro
      : typeof filaStatus?.erros === "number"
        ? filaStatus.erros
        : 0;

  const kpis: ItemKpi[] =
    aba === "instalacoes"
      ? [
          { id: "total", rotulo: "Instalações", valor: resumoInstalacoes?.total ?? paginacao.total },
          {
            id: "pend",
            rotulo: "Pendentes",
            valor: String(pendentesInst),
            tom: pendentesInst > 0 ? "alerta" : "neutro",
          },
          {
            id: "env",
            rotulo: "Enviados",
            valor: String(enviadosInst),
            tom: "positivo",
          },
          ...(naFila > 0
            ? [
                {
                  id: "fila",
                  rotulo: "Na fila",
                  valor: String(naFila),
                  tom: "marca" as const,
                },
              ]
            : []),
          ...(errosFila > 0
            ? [
                {
                  id: "err",
                  rotulo: "Erros",
                  valor: String(errosFila),
                  tom: "negativo" as const,
                },
              ]
            : []),
        ]
      : [{ id: "ret", rotulo: "Retornos (30 dias)", valor: paginacao.total }];

  const inicioFaixa =
    paginacao.total > 0 ? (paginacao.pagina - 1) * paginacao.tamanhoPagina + 1 : 0;
  const fimFaixa = Math.min(paginacao.total, paginacao.pagina * paginacao.tamanhoPagina);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <form onSubmit={filtrar} className="flex flex-wrap items-center gap-1.5">
          {aba === "instalacoes" ? (
            <input
              type="date"
              aria-label="Data de instalação"
              value={dataInput}
              onChange={(e) => {
                const novaData = e.target.value;
                setDataInput(novaData);
                iniciarNav(() => {
                  router.push(
                    hrefBoasVindas(slug, { aba, data: novaData, q: termo.trim(), page: 1 }),
                  );
                });
              }}
              className="h-control-compact w-40 rounded-md border border-input bg-card px-2 text-sm"
            />
          ) : null}
          <div className="relative w-48 sm:w-60">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Cliente, telefone ou vendedor…"
              aria-label="Buscar em boas-vindas"
              className="h-control-compact pl-8"
            />
          </div>
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNav}>
            {pendNav ? "…" : "Filtrar"}
          </Button>
        </form>

        <FaixaKpis itens={kpis} />
      </div>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {busca
            ? `Nenhum resultado para “${busca}”.`
            : aba === "retornos"
              ? "Nenhum retorno de boas-vindas nos últimos 30 dias."
              : `Nenhuma instalação na fila em ${formatarDataBr(data)}.`}
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th className="w-36">{aba === "instalacoes" ? "Plano / Vendedor" : "Vendedor"}</Th>
                <Th className="w-32">Situação</Th>
                <Th className="w-44">Datas (BRT)</Th>
                {aba === "retornos" ? <Th className="w-56">Classificação</Th> : null}
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.map((item, i) => {
                const id = Number(item.id);
                const clienteNome = nomeClienteDe(item);
                const telefone = item.telefone ? String(item.telefone) : "";
                const statusAtual =
                  (item.status as { codigo?: string } | undefined)?.codigo ||
                  String(item.status_codigo || item.status_boas_vindas || "");
                const enviadoEm = item.boas_vindas_enviado_em;
                const statusTexto =
                  aba === "instalacoes"
                    ? enviadoEm
                      ? "Enviado"
                      : "Pendente"
                    : String(item.status_nome || item.status_boas_vindas || statusAtual || "Pendente");

                const dataInstFmt = item.data_instalacao
                  ? formatarDataBr(String(item.data_instalacao))
                  : null;
                const dataEnvioFmt =
                  item.data_envio || enviadoEm
                    ? formatarDataHoraBr(String(item.data_envio || enviadoEm))
                    : null;
                const respondidoFmt = item.respondido_em
                  ? formatarDataHoraBr(String(item.respondido_em))
                  : null;

                return (
                  <LinhaTabela key={String(item.id ?? `${telefone}-${i}`)}>
                    <Td>
                      <span className="block font-medium">{clienteNome}</span>
                      {telefone ? (
                        <span className="font-mono text-xs text-muted-foreground">{telefone}</span>
                      ) : null}
                      {aba === "retornos" && item.ultima_mensagem ? (
                        <p className="mt-0.5 max-w-md truncate text-xs text-muted-foreground">
                          “{String(item.ultima_mensagem)}”
                        </p>
                      ) : null}
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {aba === "instalacoes" && item.plano ? (
                        <span className="block text-foreground">{String(item.plano)}</span>
                      ) : null}
                      <span>{String(item.vendedor || "—")}</span>
                    </Td>
                    <Td>
                      <BadgeStatus tom={tomStatusBv(statusAtual, enviadoEm)}>
                        {statusTexto}
                      </BadgeStatus>
                    </Td>
                    <Td className="text-xs text-muted-foreground tabular-nums">
                      {dataInstFmt ? <span className="block">Inst.: {dataInstFmt}</span> : null}
                      {dataEnvioFmt ? <span className="block">Envio: {dataEnvioFmt}</span> : null}
                      {respondidoFmt ? <span className="block">Resp.: {respondidoFmt}</span> : null}
                      {!dataInstFmt && !dataEnvioFmt && !respondidoFmt ? "—" : null}
                    </Td>
                    {aba === "retornos" ? (
                      <Td>
                        {Number.isFinite(id) && id > 0 && statusOpcoes.length > 0 ? (
                          <form action={acaoSt} className="flex flex-wrap items-center gap-1.5">
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={id} />
                            <select
                              name="status_codigo"
                              defaultValue={statusAtual}
                              aria-label={`Status de ${clienteNome}`}
                              className="h-control-compact rounded-md border border-input bg-card px-2 text-xs"
                              disabled={pendSt}
                            >
                              {statusOpcoes.map((s) => (
                                <option key={s.codigo} value={s.codigo}>
                                  {s.nome}
                                </option>
                              ))}
                            </select>
                            <Button type="submit" tamanho="pequeno" disabled={pendSt}>
                              Salvar
                            </Button>
                          </form>
                        ) : (
                          "—"
                        )}
                      </Td>
                    ) : null}
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      {paginacao.total > 0 ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicioFaixa}–{fimFaixa} de {paginacao.total} · pág. {paginacao.pagina}/
            {paginacao.totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno" disabled={paginacao.pagina <= 1}>
              <Link
                href={hrefBoasVindas(slug, {
                  aba,
                  data,
                  q: busca,
                  page: Math.max(1, paginacao.pagina - 1),
                })}
                aria-disabled={paginacao.pagina <= 1}
                className={paginacao.pagina <= 1 ? "pointer-events-none opacity-50" : undefined}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Link>
            </Button>
            <Button
              asChild
              tamanho="pequeno"
              variante="contorno"
              disabled={paginacao.pagina >= paginacao.totalPaginas}
            >
              <Link
                href={hrefBoasVindas(slug, {
                  aba,
                  data,
                  q: busca,
                  page: Math.min(paginacao.totalPaginas, paginacao.pagina + 1),
                })}
                aria-disabled={paginacao.pagina >= paginacao.totalPaginas}
                className={
                  paginacao.pagina >= paginacao.totalPaginas
                    ? "pointer-events-none opacity-50"
                    : undefined
                }
              >
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
