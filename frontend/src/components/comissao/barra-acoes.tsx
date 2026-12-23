"use client";

import { ChevronDown, FileSpreadsheet, FileText, MessageCircle, Search } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { FechamentoMesComissao } from "@/components/comissao/fechamento-mes";
import { TabelaExtratoFolha } from "@/components/comissao/tabela-extrato";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { enviarFolhaWhatsApp } from "@/lib/acoes-comissao";
import type { EstadoAcaoComissao, LinhaExtratoFolha, VendedorFolha } from "@/lib/comissao-modelos";

const INICIAL: EstadoAcaoComissao = {};

const CLASSE_SELECT_FILTRO =
  "h-control-compact min-w-[190px] max-w-[260px] rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/25";

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

type Props = {
  slug: string;
  mes: number;
  ano: number;
  vendedores: VendedorFolha[];
  periodo?: string;
  statusFechamento: "Fechado" | "Aberto";
};

export function BarraAcoesFolha({
  slug,
  mes,
  ano,
  vendedores,
  periodo,
  statusFechamento,
}: Props) {
  const [vendedorId, setVendedorId] = useState(
    () => String(vendedores[0]?.vendedor_id ?? ""),
  );
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [modalWppAberto, setModalWppAberto] = useState(false);
  const [buscaLote, setBuscaLote] = useState("");

  const [, acaoWpp, pendWpp] = useActionState(async (prev: EstadoAcaoComissao, form: FormData) => {
    const res = await enviarFolhaWhatsApp(prev, form);
    if (res.ok) {
      toast.success(res.detalhe || "Folha enviada via WhatsApp.");
      setModalWppAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);

  const atual = vendedores.find((v) => String(v.vendedor_id) === vendedorId) ?? vendedores[0];
  const resumo = atual?.resumo || {};
  const planos = resumo.por_plano || [];
  const extrato = (atual?.extrato || []) as LinhaExtratoFolha[];
  const totalLiquido = vendedores.reduce(
    (acc, v) => acc + Number(v.resumo?.liquido ?? 0),
    0,
  );

  const vendedoresFiltradosLote = useMemo(() => {
    const termo = buscaLote.trim().toLowerCase();
    if (!termo) return vendedores;
    return vendedores.filter((v) => {
      const nome = (v.vendedor_nome || v.username || `#${v.vendedor_id}`).toLowerCase();
      return nome.includes(termo);
    });
  }, [buscaLote, vendedores]);

  function alternarSelecionado(id: string) {
    setSelecionados((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function exportar(tipo: string) {
    const params = new URLSearchParams({
      tipo,
      ano: String(ano),
      mes: String(mes),
    });
    const ids =
      selecionados.length > 0
        ? selecionados
        : vendedorId
          ? [vendedorId]
          : [];
    if (ids.length) params.set("vendedores_ids", ids.join(","));
    window.open(`/t/${slug}/comissao/exportar?${params}`, "_blank");
  }

  if (vendedores.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum dado de folha para {periodo || `${mes}/${ano}`}.
      </p>
    );
  }

  const formWppId = "form-comissao-envio-wpp-lote";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="comissao-vendedor">
            Vendedor com venda no mês
          </label>
          <select
            id="comissao-vendedor"
            aria-label="Vendedor com venda no mês"
            className={CLASSE_SELECT_FILTRO}
            value={vendedorId}
            onChange={(e) => setVendedorId(e.target.value)}
          >
            {vendedores.map((v) => (
              <option key={String(v.vendedor_id)} value={String(v.vendedor_id)}>
                {v.vendedor_nome || v.username || `#${v.vendedor_id}`}
              </option>
            ))}
          </select>

          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
            {resumo.origem_valores === "manual" ||
            String(resumo.faixa_aplicada || "").toLowerCase().includes("vendedor")
              ? "Regras por vendedor"
              : `Faixa: ${resumo.faixa_aplicada || "—"}`}
          </span>
          {resumo.total_qtd_vendas_folha != null ? (
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
              Instalados: <strong className="text-foreground">{resumo.total_qtd_vendas_folha}</strong>
            </span>
          ) : null}

          <FechamentoMesComissao
            slug={slug}
            mes={mes}
            ano={ano}
            status={statusFechamento}
            totalLiquido={totalLiquido}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" tamanho="pequeno" variante="contorno" disabled={pendWpp}>
                Ações
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  setBuscaLote("");
                  setModalWppAberto(true);
                }}
              >
                <MessageCircle aria-hidden="true" />
                Enviar em lote (WhatsApp)…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => exportar("pdf")}>
                <FileText aria-hidden="true" />
                Exportar PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exportar("excel-resumo")}>
                <FileSpreadsheet aria-hidden="true" />
                Excel Resumo
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exportar("excel-extrato")}>
                <FileSpreadsheet aria-hidden="true" />
                Excel Extrato
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <article className="flex min-h-0 flex-1 flex-col overflow-auto rounded-lg border border-border bg-card">
        {(resumo.alertas_folha || []).length > 0 ? (
          <div className="border-b border-border bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <strong>Atenção — adiantamento sábado sem data de abertura da O.S.</strong>
            <ul className="mt-1 list-disc pl-5">
              {(resumo.alertas_folha || []).map((a) => (
                <li key={String(a.venda_id)}>
                  #{a.venda_id} OS {a.os || "—"} — {a.nome || "Cliente"} ({a.situacao || "—"})
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <AreaTabela className="max-h-72 flex-none rounded-none border-0">
          <TabelaOperacional className="min-w-[720px]">
            <CabecalhoTabela>
              <tr>
                <Th>Plano</Th>
                <Th className="text-center">Qtd a pagar</Th>
                <Th className="text-center">Qtd antecipada</Th>
                <Th className="text-right">Já adiant.</Th>
                <Th className="text-right">Unit.</Th>
                <Th className="text-right">Total</Th>
                <Th className="text-right">Comissão</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {planos.map((p, i) => {
                const nome = String(p.plano_nome || p.plano || p.nome || `Plano ${i + 1}`);
                const qtdAnt = Number(p.qtd_antecipada || 0);
                const valAdiant = Number(p.valor_total_antecipado || 0);
                const valComp = Number(p.valor_total_complemento_sabado || 0);
                if (
                  !(
                    Number(p.qtd_instalada_a_pagar || 0) > 0 ||
                    qtdAnt > 0 ||
                    Number(p.valor_total_instalados || 0) > 0 ||
                    valAdiant > 0 ||
                    valComp > 0
                  )
                ) {
                  return null;
                }
                return (
                  <LinhaTabela key={`${nome}-${i}`}>
                    <Td>{nome}</Td>
                    <Td className="text-center">{p.qtd_instalada_a_pagar ?? 0}</Td>
                    <Td className="text-center">{qtdAnt}</Td>
                    <Td className="text-right text-sky-700 dark:text-sky-300">
                      {qtdAnt > 0
                        ? valComp !== 0
                          ? `${dinheiro(valAdiant)} + ${dinheiro(valComp)} comp.`
                          : dinheiro(valAdiant)
                        : "—"}
                    </Td>
                    <Td className="text-right">
                      {p.valor_unitario_instalados != null
                        ? dinheiro(p.valor_unitario_instalados)
                        : "—"}
                    </Td>
                    <Td className="text-right">{dinheiro(p.valor_total_instalados)}</Td>
                    <Td className="text-right font-medium">{dinheiro(p.comissao_total)}</Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>

        <div className="grid gap-2 border-t border-border px-3 py-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div>
            Comissão: <strong>{dinheiro(resumo.comissao_total_geral)}</strong>
          </div>
          {Number(resumo.complemento_sabado_total || 0) !== 0 ? (
            <div className="text-emerald-700 dark:text-emerald-300">
              Compl. sábado: + {dinheiro(resumo.complemento_sabado_total)}
            </div>
          ) : null}
          <div className="text-destructive">
            Descontos: − {dinheiro(resumo.total_descontos)}
          </div>
          <div className="text-emerald-700 dark:text-emerald-300">
            Bônus: + {dinheiro(resumo.total_bonus)}
          </div>
          <div>
            Líquido:{" "}
            <strong className="text-base text-emerald-700 dark:text-emerald-300">
              {dinheiro(resumo.liquido)}
            </strong>
          </div>
        </div>

        {(resumo.detalhes_descontos || []).length > 0 ? (
          <div className="border-t border-border px-3 py-2 text-sm">
            <p className="mb-2 font-medium text-muted-foreground">Lançamentos descontados</p>
            <ul className="space-y-1">
              {(resumo.detalhes_descontos || []).map((d, i) => (
                <li key={i} className="flex justify-between gap-4 text-destructive">
                  <span>
                    {d.motivo || "Desconto"}
                    {d.quantidade != null && Number(d.quantidade) > 0
                      ? ` (${d.quantidade} un.)`
                      : ""}
                  </span>
                  <span>− {dinheiro(d.valor)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <TabelaExtratoFolha
          extrato={extrato}
          onExportExcel={() => exportar("excel-extrato")}
        />
      </article>

      <ModalPadrao
        aberto={modalWppAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendWpp) setModalWppAberto(false);
        }}
        titulo="Enviar folha de comissão via WhatsApp"
        subtitulo="Selecione os vendedores que receberão o resumo da competência. Se nenhum for marcado, envia para o vendedor atualmente selecionado."
        rotuloAcao={selecionados.length > 0 ? `Enviar para ${selecionados.length}` : "Enviar para atual"}
        formId={formWppId}
        loading={pendWpp}
        className="max-w-lg"
      >
        <form id={formWppId} action={acaoWpp} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="ano" value={ano} />
          <input type="hidden" name="mes" value={mes} />
          <input type="hidden" name="vendedor_id" value={vendedorId} />
          <input type="hidden" name="vendedores_ids" value={selecionados.join(",")} />

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={buscaLote}
                onChange={(e) => setBuscaLote(e.target.value)}
                placeholder="Buscar vendedor…"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() =>
                setSelecionados(vendedoresFiltradosLote.map((v) => String(v.vendedor_id)))
              }
            >
              Todos
            </Button>
            <Button
              type="button"
              tamanho="pequeno"
              variante="discreto"
              onClick={() => setSelecionados([])}
            >
              Limpar
            </Button>
          </div>

          <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {vendedoresFiltradosLote.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                Nenhum vendedor encontrado.
              </p>
            ) : (
              vendedoresFiltradosLote.map((v) => {
                const id = String(v.vendedor_id);
                const marcado = selecionados.includes(id);
                return (
                  <label
                    key={id}
                    className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-muted/50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => alternarSelecionado(id)}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <span className="truncate">
                        {v.vendedor_nome || v.username || `#${v.vendedor_id}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {dinheiro(v.resumo?.liquido)}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </form>
      </ModalPadrao>
    </div>
  );
}
