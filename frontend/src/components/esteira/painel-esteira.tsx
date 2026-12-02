"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState, useTransition } from "react";

import {
  ModalAgendamento,
  ModalConfigEsteira,
  ModalEditarVendaEsteira,
  ModalInstalacao,
  ModalLembrete,
  ModalPendencia,
} from "@/components/esteira/modais-esteira";
import {
  PainelChurnTratamento,
  PainelGestaoAproveitamento,
  PainelTempoEsteira,
} from "@/components/esteira/paineis-auxiliares";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/campo";
import {
  ACAO_ESTEIRA_INICIAL,
  cancelarConsultaStatusPap,
  cancelarNio,
  iniciarConsultaStatusPap,
  iniciarNioMassa,
  nioUnitario,
  patchVendaEsteira,
  possoAntecipar,
  possoReagendar,
  reagendarClienteLote,
} from "@/lib/acoes-esteira";
import {
  ABAS_ESTEIRA,
  enderecoVenda,
  formatarDataCurta,
  idStatusEsteira,
  nomeMotivo,
  nomeStatusEsteira,
  rotuloListaAgendamento,
  rotuloPeriodo,
  tipoMotivo,
  type AbaEsteira,
  type ConfigEsteira,
  type ContadoresEsteira,
  type VendaEsteira,
} from "@/lib/esteira-modelos";
import { cn } from "@/lib/utils";

type StatusOpcao = { id: number; nome: string };
type MotivoOpcao = { id: number; nome: string; tipo_pendencia?: string };

type Props = {
  slug: string;
  abaAtual: AbaEsteira;
  itens: VendaEsteira[];
  total?: number;
  page: number;
  pageSize: number;
  buscaAtual: string;
  turnoAtual: string;
  tipoPendenciaAtual: string;
  dataDiaAtual: string;
  statusLista: StatusOpcao[];
  motivos: MotivoOpcao[];
  contadores?: ContadoresEsteira | null;
  podeGestao: boolean;
  config?: ConfigEsteira | null;
  gestaoDados?: Record<string, unknown> | null;
  churnDados?: Record<string, unknown> | null;
  tempoDados?: Record<string, unknown> | null;
};

export function PainelEsteira({
  slug,
  abaAtual,
  itens,
  total = 0,
  page,
  pageSize,
  buscaAtual,
  turnoAtual,
  tipoPendenciaAtual,
  dataDiaAtual,
  statusLista,
  motivos,
  contadores,
  podeGestao,
  config = null,
  gestaoDados = null,
  churnDados = null,
  tempoDados = null,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [busca, setBusca] = useState(buscaAtual);
  const [wppAtivo, setWppAtivo] = useState(true);
  const [modalAg, setModalAg] = useState(false);
  const [modalInst, setModalInst] = useState(false);
  const [modalPend, setModalPend] = useState(false);
  const [modalEditar, setModalEditar] = useState(false);
  const [modalCfg, setModalCfg] = useState(false);
  const [modalLembrete, setModalLembrete] = useState(false);
  const [vendaAlvo, setVendaAlvo] = useState<VendaEsteira | null>(null);
  const [statusAlvo, setStatusAlvo] = useState<number | "">("");

  const [, acaoPap, pendPap] = useActionState(iniciarConsultaStatusPap, ACAO_ESTEIRA_INICIAL);
  const [, acaoCancelPap, pendCancelPap] = useActionState(
    cancelarConsultaStatusPap,
    ACAO_ESTEIRA_INICIAL,
  );
  const [, acaoNio, pendNio] = useActionState(iniciarNioMassa, ACAO_ESTEIRA_INICIAL);
  const [, acaoCancelNio, pendCancelNio] = useActionState(cancelarNio, ACAO_ESTEIRA_INICIAL);
  const [, acaoNioU, pendNioU] = useActionState(nioUnitario, ACAO_ESTEIRA_INICIAL);
  const [, acaoAnt, pendAnt] = useActionState(possoAntecipar, ACAO_ESTEIRA_INICIAL);
  const [, acaoReag, pendReag] = useActionState(possoReagendar, ACAO_ESTEIRA_INICIAL);
  const [, acaoReagCli, pendReagCli] = useActionState(reagendarClienteLote, ACAO_ESTEIRA_INICIAL);
  const [, acaoPatchDireto, pendPatch] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);

  const abas = useMemo(
    () => ABAS_ESTEIRA.filter((a) => !a.gestao || podeGestao || a.valor === "TEMPO_TRATAMENTO"),
    [podeGestao],
  );

  function navegar(opts: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();
    const aba = String(opts.aba ?? abaAtual);
    if (aba !== "TODOS") params.set("aba", aba);
    const search = opts.search !== undefined ? String(opts.search) : busca;
    if (search.trim().length >= 2) params.set("search", search.trim());
    const turno = opts.turno !== undefined ? String(opts.turno) : turnoAtual;
    if (turno) params.set("turno", turno);
    const tipo = opts.tipo_pendencia !== undefined ? String(opts.tipo_pendencia) : tipoPendenciaAtual;
    if (tipo) params.set("tipo_pendencia", tipo);
    const dia = opts.data_dia !== undefined ? String(opts.data_dia) : dataDiaAtual;
    if (dia) params.set("data_dia", dia);
    const p = opts.page !== undefined ? Number(opts.page) : page;
    if (p > 1) params.set("page", String(p));
    const ps = opts.page_size !== undefined ? Number(opts.page_size) : pageSize;
    if (ps !== 50) params.set("page_size", String(ps));
    const q = params.toString();
    startTransition(() => router.push(`/t/${slug}/esteira${q ? `?${q}` : ""}`));
  }

  function aoMudarStatus(venda: VendaEsteira, statusId: string) {
    const idNum = Number(statusId);
    const st = statusLista.find((s) => s.id === idNum);
    const nome = (st?.nome || "").toUpperCase();
    setVendaAlvo(venda);
    setStatusAlvo(idNum);
    if (nome.includes("AGENDADO")) {
      setModalAg(true);
      return;
    }
    if (nome.includes("INSTALADA")) {
      setModalInst(true);
      return;
    }
    if (nome.includes("PENDEN") || nome.includes("CANCEL")) {
      setModalPend(true);
      return;
    }
    const fd = new FormData();
    fd.set("slug", slug);
    fd.set("venda_id", String(venda.id));
    fd.set("status_esteira", statusId);
    fd.set("enviar_whatsapp", wppAtivo ? "true" : "false");
    startTransition(() => {
      void acaoPatchDireto(fd);
    });
  }

  const totalPages = Math.max(1, Math.ceil((total || itens.length) / pageSize));
  const listaOuPainel =
    abaAtual === "GESTAO_APROVEITAMENTO" ||
    abaAtual === "CHURN_TRATAMENTO" ||
    abaAtual === "TEMPO_TRATAMENTO";

  return (
    <div className="flex flex-col gap-5">
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px" aria-label="Abas esteira">
        {abas.map((aba) => (
          <button
            key={aba.valor}
            type="button"
            disabled={pendente}
            onClick={() => navegar({ aba: aba.valor, page: 1 })}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
              abaAtual === aba.valor
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {aba.rotulo}
            {aba.valor === "TODOS" && contadores?.todos != null ? ` (${contadores.todos})` : ""}
            {aba.valor === "AGENDADO" && contadores?.agendados != null
              ? ` (${contadores.agendados})`
              : ""}
            {aba.valor === "PENDEN" && contadores?.pendentes != null
              ? ` (${contadores.pendentes})`
              : ""}
          </button>
        ))}
      </nav>

      {!listaOuPainel ? (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") navegar({ search: busca, page: 1 });
                  }}
                  placeholder="CPF ou O.S."
                  className="h-10 pl-10"
                  aria-label="Buscar"
                />
              </div>
              <Button type="button" onClick={() => navegar({ search: busca, page: 1 })}>
                Filtrar
              </Button>
              {abaAtual === "AGENDADO" || abaAtual === "TODOS" ? (
                <div className="flex flex-wrap gap-1">
                  {["", "MANHA", "TARDE"].map((t) => (
                    <Button
                      key={t || "todos"}
                      type="button"
                      tamanho="pequeno"
                      variante={turnoAtual === t ? "primario" : "contorno"}
                      onClick={() => navegar({ turno: t, page: 1 })}
                    >
                      {t === "" ? "Turno: todos" : rotuloPeriodo(t)}
                    </Button>
                  ))}
                </div>
              ) : null}
              {abaAtual === "PENDEN" || abaAtual === "TODOS" ? (
                <div className="flex flex-wrap gap-1">
                  {["", "CLIENTE", "TECNICA"].map((t) => (
                    <Button
                      key={t || "tp"}
                      type="button"
                      tamanho="pequeno"
                      variante={tipoPendenciaAtual === t ? "primario" : "contorno"}
                      onClick={() => navegar({ tipo_pendencia: t, page: 1 })}
                    >
                      {t === "" ? "Tipo: todos" : t === "CLIENTE" ? "Cliente" : "Técnica"}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <form action={acaoPap}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="aba" value={abaAtual} />
                <input type="hidden" name="busca" value={busca} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendPap}>
                  Consultar PAP
                </Button>
              </form>
              <form action={acaoCancelPap}>
                <input type="hidden" name="slug" value={slug} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendCancelPap}>
                  Cancelar PAP
                </Button>
              </form>
              <form action={acaoNio}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="aba" value={abaAtual} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNio}>
                  Nio massa
                </Button>
              </form>
              <form action={acaoCancelNio}>
                <input type="hidden" name="slug" value={slug} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendCancelNio}>
                  Cancelar Nio
                </Button>
              </form>
              <form action={acaoReagCli}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="aba" value={abaAtual} />
                <input type="hidden" name="confirmar" value="true" />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendReagCli}>
                  Reagendar cliente
                </Button>
              </form>
              <Button
                type="button"
                tamanho="pequeno"
                variante={wppAtivo ? "primario" : "contorno"}
                onClick={() => setWppAtivo((v) => !v)}
              >
                WPP {wppAtivo ? "ON" : "OFF"}
              </Button>
              <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setModalCfg(true)}>
                Config WPP
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() => setModalLembrete(true)}
              >
                Lembrete
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() =>
                  window.open(
                    `/t/${slug}/esteira/exportar?tipo=agendados_pendentes`,
                    "_blank",
                  )
                }
              >
                Excel Agend.+Pend.
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() => {
                  const flow =
                    abaAtual === "INSTALADAS"
                      ? "esteira_instaladas"
                      : abaAtual === "VENDAS_TOTAIS"
                        ? "esteira_todas"
                        : "esteira";
                  window.open(`/t/${slug}/esteira/exportar?tipo=excel&flow=${flow}`, "_blank");
                }}
              >
                Excel filtro
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() =>
                  window.open(
                    `/t/${slug}/esteira/exportar?tipo=agendamentos&data=${new Date().toISOString().slice(0, 10)}`,
                    "_blank",
                  )
                }
              >
                Agend. do dia
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() =>
                  window.open(`/t/${slug}/esteira/exportar?tipo=pend_indevidas`, "_blank")
                }
              >
                Pend. indevidas
              </Button>
            </div>
          </div>

          {itens.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
              Nenhuma venda neste filtro.
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                      <th className="px-3 py-3 font-medium">#</th>
                      <th className="px-3 py-3 font-medium">Ações</th>
                      <th className="px-3 py-3 font-medium">O.S.</th>
                      <th className="px-3 py-3 font-medium">Motivo</th>
                      <th className="px-3 py-3 font-medium">Agenda</th>
                      <th className="px-3 py-3 font-medium">Cliente</th>
                      <th className="px-3 py-3 font-medium">Status</th>
                      <th className="px-3 py-3 font-medium">Vendedor</th>
                      <th className="px-3 py-3 font-medium">Plano</th>
                      <th className="px-3 py-3 font-medium">Lista agend.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((venda) => {
                      const esteiraNome = nomeStatusEsteira(venda).toUpperCase();
                      const motivoTxt = nomeMotivo(venda);
                      const tipo = tipoMotivo(venda).toUpperCase();
                      const cpf = (venda.cliente_cpf_cnpj || "").replace(/\D/g, "");
                      const podeNio =
                        esteiraNome.includes("PENDEN") &&
                        motivoTxt.includes("7029") &&
                        tipo.includes("CLIENTE") &&
                        cpf.length === 11;
                      return (
                        <tr key={venda.id} className="border-b border-border last:border-0">
                          <td className="px-3 py-2 tabular-nums font-medium">{venda.id}</td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <Button
                                type="button"
                                tamanho="pequeno"
                                variante="contorno"
                                onClick={() => {
                                  setVendaAlvo(venda);
                                  setModalEditar(true);
                                }}
                              >
                                Editar
                              </Button>
                              {esteiraNome.includes("PENDEN") ? (
                                <form action={acaoReag}>
                                  <input type="hidden" name="slug" value={slug} />
                                  <input type="hidden" name="venda_id" value={venda.id} />
                                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendReag}>
                                    Reagendar?
                                  </Button>
                                </form>
                              ) : null}
                              {esteiraNome.includes("AGENDADO") ? (
                                <form action={acaoAnt}>
                                  <input type="hidden" name="slug" value={slug} />
                                  <input type="hidden" name="venda_id" value={venda.id} />
                                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendAnt}>
                                    Antecipar?
                                  </Button>
                                </form>
                              ) : null}
                              {podeNio ? (
                                <form action={acaoNioU}>
                                  <input type="hidden" name="slug" value={slug} />
                                  <input type="hidden" name="venda_id" value={venda.id} />
                                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNioU}>
                                    Nio
                                  </Button>
                                </form>
                              ) : null}
                              <Button
                                type="button"
                                tamanho="pequeno"
                                variante="discreto"
                                title="Copiar endereço"
                                onClick={() => void navigator.clipboard.writeText(enderecoVenda(venda))}
                              >
                                End.
                              </Button>
                              {venda.telefone1 ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  title="Copiar telefone"
                                  onClick={() =>
                                    void navigator.clipboard.writeText(String(venda.telefone1))
                                  }
                                >
                                  Tel.
                                </Button>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-3 py-2 tabular-nums">{venda.ordem_servico || "—"}</td>
                          <td className="px-3 py-2">
                            <div className="text-xs text-muted-foreground">{tipo || "—"}</div>
                            <div>{motivoTxt}</div>
                          </td>
                          <td className="px-3 py-2">
                            <div>{formatarDataCurta(venda.data_agendamento)}</div>
                            <div className="text-xs text-muted-foreground">
                              {rotuloPeriodo(venda.periodo_agendamento)}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{venda.cliente_nome_razao_social || "—"}</div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {venda.cliente_cpf_cnpj}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <Select
                              className="h-8 min-w-[9rem] text-xs"
                              value={String(idStatusEsteira(venda) || "")}
                              disabled={pendPatch}
                              onChange={(e) => aoMudarStatus(venda, e.target.value)}
                              aria-label={`Status venda ${venda.id}`}
                            >
                              {statusLista.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.nome}
                                </option>
                              ))}
                            </Select>
                          </td>
                          <td className="px-3 py-2">{venda.vendedor_nome || "—"}</td>
                          <td className="px-3 py-2">{venda.plano_nome || "—"}</td>
                          <td className="px-3 py-2 text-xs">{rotuloListaAgendamento(venda)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  disabled={page <= 1 || pendente}
                  onClick={() => navegar({ page: 1 })}
                >
                  «
                </Button>
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  disabled={page <= 1 || pendente}
                  onClick={() => navegar({ page: page - 1 })}
                >
                  ‹
                </Button>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {page} / {totalPages}
                </span>
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  disabled={page >= totalPages || pendente}
                  onClick={() => navegar({ page: page + 1 })}
                >
                  ›
                </Button>
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  disabled={page >= totalPages || pendente}
                  onClick={() => navegar({ page: totalPages })}
                >
                  »
                </Button>
                <Select
                  className="h-8 w-24 text-xs"
                  value={String(pageSize)}
                  onChange={(e) => navegar({ page_size: Number(e.target.value), page: 1 })}
                  aria-label="Itens por página"
                >
                  {[50, 100, 200, 500].map((n) => (
                    <option key={n} value={n}>
                      {n}/pág
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}
        </>
      ) : null}

      {abaAtual === "GESTAO_APROVEITAMENTO" && gestaoDados ? (
        <PainelGestaoAproveitamento dados={gestaoDados} />
      ) : null}
      {abaAtual === "CHURN_TRATAMENTO" && churnDados ? (
        <PainelChurnTratamento dados={churnDados} />
      ) : null}
      {abaAtual === "TEMPO_TRATAMENTO" && tempoDados ? (
        <PainelTempoEsteira dados={tempoDados} />
      ) : null}
      {listaOuPainel && !gestaoDados && !churnDados && !tempoDados ? (
        <p className="text-sm text-muted-foreground">Sem dados para esta aba ou sem permissão.</p>
      ) : null}

      <ModalAgendamento
        slug={slug}
        aberto={modalAg}
        onFechar={() => setModalAg(false)}
        venda={vendaAlvo}
        statusId={statusAlvo}
      />
      <ModalInstalacao
        slug={slug}
        aberto={modalInst}
        onFechar={() => setModalInst(false)}
        venda={vendaAlvo}
        statusId={statusAlvo}
      />
      <ModalPendencia
        slug={slug}
        aberto={modalPend}
        onFechar={() => setModalPend(false)}
        venda={vendaAlvo}
        statusId={statusAlvo}
        motivos={motivos}
      />
      <ModalEditarVendaEsteira
        slug={slug}
        aberto={modalEditar}
        onFechar={() => setModalEditar(false)}
        venda={vendaAlvo}
        statusLista={statusLista}
      />
      <ModalConfigEsteira
        slug={slug}
        aberto={modalCfg}
        onFechar={() => setModalCfg(false)}
        config={config}
      />
      <ModalLembrete slug={slug} aberto={modalLembrete} onFechar={() => setModalLembrete(false)} />
    </div>
  );
}
