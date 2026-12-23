"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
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
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { registrarRespostaGc, type EstadoAntecipar } from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

const OPCOES_RESPOSTA = [
  { valor: "solicitado", rotulo: "Solicitado" },
  { valor: "antecipada", rotulo: "Antecipada" },
  { valor: "nao_antecipada", rotulo: "Não antecipada" },
];

const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground";

type Paginacao = {
  total: number;
  pagina: number;
  tamanhoPagina: number;
  totalPaginas: number;
};

type Props = {
  slug: string;
  itens: Array<Record<string, unknown>>;
  busca: string;
  podeRegistrarRespostaGc: boolean;
  paginacao: Paginacao;
};

function hrefHistorico(slug: string, q: string, page: number) {
  const sp = new URLSearchParams({ aba: "historico" });
  if (q) sp.set("q", q);
  if (page > 1) sp.set("page", String(page));
  return `/t/${slug}/antecipar-instalacao?${sp.toString()}`;
}

export function PainelHistoricoAntecipar({
  slug,
  itens,
  busca,
  podeRegistrarRespostaGc,
  paginacao,
}: Props) {
  const [alvo, setAlvo] = useState<Record<string, unknown> | null>(null);
  const [, acao, pend] = useActionState(
    async (prev: EstadoAntecipar, fd: FormData) => {
      const r = await registrarRespostaGc(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe || "Resposta GC registrada.");
        setAlvo(null);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );
  const idAlvo = alvo ? Number(alvo.id) : 0;
  const inicio =
    paginacao.total > 0 ? (paginacao.pagina - 1) * paginacao.tamanhoPagina + 1 : 0;
  const fim = Math.min(paginacao.total, paginacao.pagina * paginacao.tamanhoPagina);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {itens.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {busca
            ? `Nenhum registro encontrado para “${busca}”.`
            : "Nenhum histórico de antecipação registrado."}
        </div>
      ) : (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {itens.map((item, i) => {
              const id = Number(item.id);
              const temResposta = Boolean(item.resposta_gc);
              const podeRegistrar =
                (podeRegistrarRespostaGc || Boolean(item.pode_registrar_resposta_gc)) &&
                !temResposta &&
                id > 0;
              return (
                <li
                  key={String(item.id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {String(item.cliente_nome || item.ordem_servico || `#${item.id ?? i + 1}`)}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        OS: {String(item.ordem_servico || "—")} ·{" "}
                        {String(item.tipo_solicitacao_label || item.tipo_solicitacao || "—")}
                      </p>
                    </div>
                    <BadgeStatus tom={temResposta ? "positivo" : "alerta"}>
                      {String(item.resposta_gc_label || item.resposta_gc || "Aguardando GC")}
                    </BadgeStatus>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      {String(item.data_solicitacao || item.criado_em || "—")}
                    </span>
                    {podeRegistrar ? (
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => setAlvo(item)}
                      >
                        Registrar GC
                      </Button>
                    ) : (
                      <span>{String(item.status_envio || item.status || "—")}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <AreaTabela className="hidden md:block">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Cliente / OS</Th>
                  <Th className="w-36">Tipo</Th>
                  <Th className="w-40">Envio</Th>
                  <Th className="w-36">Solicitado em</Th>
                  <Th className="w-44">Resposta GC</Th>
                  <Th className="w-28 text-right">Ação</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((item, i) => {
                  const id = Number(item.id);
                  const temResposta = Boolean(item.resposta_gc);
                  const podeRegistrar =
                    (podeRegistrarRespostaGc || Boolean(item.pode_registrar_resposta_gc)) &&
                    !temResposta &&
                    id > 0;
                  return (
                    <LinhaTabela key={String(item.id ?? i)}>
                      <Td>
                        <span className="block font-medium">
                          {String(
                            item.cliente_nome ||
                              item.ordem_servico ||
                              item.venda_id ||
                              `#${item.id ?? i + 1}`,
                          )}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          OS: {String(item.ordem_servico || "—")} · {String(item.usuario_nome || "—")}
                        </span>
                      </Td>
                      <Td className="text-xs">
                        {String(item.tipo_solicitacao_label || item.tipo_solicitacao || "—")}
                      </Td>
                      <Td>
                        <BadgeStatus tom={item.sucesso ? "positivo" : "neutro"}>
                          {String(item.status_envio || item.status || "—")}
                        </BadgeStatus>
                      </Td>
                      <Td className="text-xs text-muted-foreground tabular-nums">
                        {String(item.data_solicitacao || item.criado_em || "—")}
                      </Td>
                      <Td>
                        <BadgeStatus tom={temResposta ? "positivo" : "alerta"}>
                          {String(item.resposta_gc_label || item.resposta_gc || "Aguardando GC")}
                        </BadgeStatus>
                      </Td>
                      <Td className="text-right">
                        {podeRegistrar ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="contorno"
                            onClick={() => setAlvo(item)}
                          >
                            Registrar
                          </Button>
                        ) : (
                          "—"
                        )}
                      </Td>
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </>
      )}

      {paginacao.total > 0 ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicio}–{fim} de {paginacao.total} · pág. {paginacao.pagina}/
            {paginacao.totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno" disabled={paginacao.pagina <= 1}>
              <Link
                href={hrefHistorico(slug, busca, Math.max(1, paginacao.pagina - 1))}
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
                href={hrefHistorico(
                  slug,
                  busca,
                  Math.min(paginacao.totalPaginas, paginacao.pagina + 1),
                )}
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

      <ModalPadrao
        aberto={Boolean(alvo) && idAlvo > 0}
        onAbertoChange={(proximo) => {
          if (!proximo && !pend) setAlvo(null);
        }}
        titulo="Registrar resposta GC"
        subtitulo={
          alvo
            ? String(alvo.cliente_nome || alvo.ordem_servico || alvo.venda_id || "")
            : undefined
        }
        rotuloAcao="Registrar"
        formId="form-resposta-gc"
        loading={pend}
      >
        {alvo && idAlvo > 0 ? (
          <form id="form-resposta-gc" action={acao} className="flex flex-col gap-3">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="id" value={String(idAlvo)} />
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Resposta GC</span>
              <select
                name="resposta_gc"
                required
                defaultValue=""
                aria-label="Resposta GC"
                className={CLASSE_SELECT_FORM}
              >
                <option value="" disabled>
                  Selecione
                </option>
                {OPCOES_RESPOSTA.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Complemento ao vendedor</span>
              <Input name="complemento_mensagem_vendedor" placeholder="Opcional" />
            </label>
          </form>
        ) : null}
      </ModalPadrao>
    </div>
  );
}
