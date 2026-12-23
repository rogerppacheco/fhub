"use client";

import { ChevronDown, RefreshCw, Search, Send } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useMemo, useState } from "react";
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
import { BarraAcoesFunil } from "@/components/funil/barra-acoes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  dispararMailingElegiveis,
  dispararMailingLote,
  type EstadoAcaoFunil,
} from "@/lib/acoes-funil";
import {
  formatarDataHora,
  type AbaFunil,
  type MailingLoteResumo,
  type PedidoHistoricoPap,
  type TentativaFunilWpp,
} from "@/lib/funil-modelos";

const INICIAL: EstadoAcaoFunil = {};

function useFiltrosFunilUrl() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [busca, setBusca] = useState(() => searchParams.get("q") ?? "");
  const [soElegiveis, setSoElegiveis] = useState(() => searchParams.get("elegiveis") === "1");

  const atualizar = useCallback(
    (patch: { q?: string; elegiveis?: boolean }) => {
      if (patch.q !== undefined) setBusca(patch.q);
      if (patch.elegiveis !== undefined) setSoElegiveis(patch.elegiveis);
      if (typeof window === "undefined") return;
      const sp = new URLSearchParams(window.location.search);
      if (patch.q !== undefined) {
        if (patch.q) sp.set("q", patch.q);
        else sp.delete("q");
      }
      if (patch.elegiveis !== undefined) {
        if (patch.elegiveis) sp.set("elegiveis", "1");
        else sp.delete("elegiveis");
      }
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  return { busca, soElegiveis, atualizar };
}

export function ListaHistoricoPap({
  slug,
  aba,
  itens,
}: {
  slug: string;
  aba: AbaFunil;
  itens: PedidoHistoricoPap[];
}) {
  const { busca, soElegiveis, atualizar } = useFiltrosFunilUrl();
  const [selecionados, setSelecionados] = useState<number[]>([]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return itens.filter((p) => {
      if (soElegiveis && p.elegivel_wpp === false) return false;
      if (!termo) return true;
      return `${p.numero_pedido} ${p.cliente_nome ?? ""} ${p.cpf_cnpj ?? ""} ${p.telefone ?? ""} ${p.pdv ?? ""}`
        .toLowerCase()
        .includes(termo);
    });
  }, [itens, busca, soElegiveis]);

  function toggle(id: number) {
    setSelecionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleTodos() {
    if (selecionados.length === visiveis.length) setSelecionados([]);
    else setSelecionados(visiveis.map((p) => p.id));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => atualizar({ q: e.target.value })}
              placeholder="Buscar pedido, CPF, telefone…"
              className="h-control-compact w-56 pl-8 text-xs sm:w-64"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={soElegiveis}
              onChange={(e) => atualizar({ elegiveis: e.target.checked })}
              className="size-3.5 rounded border-input accent-primary"
            />
            Só elegíveis WPP
          </label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {visiveis.length} registro(s)
          </span>
        </div>

        <BarraAcoesFunil slug={slug} aba={aba} selecionados={selecionados} />
      </div>

      {visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum pedido nesta aba.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional className="min-w-0 table-fixed">
            <CabecalhoTabela>
              <tr>
                <Th className="w-[40px]">
                  <input
                    type="checkbox"
                    checked={selecionados.length === visiveis.length && visiveis.length > 0}
                    onChange={toggleTodos}
                    aria-label="Selecionar todos"
                  />
                </Th>
                <Th className="w-[16%]">Pedido</Th>
                <Th className="w-[32%]">Cliente</Th>
                <Th className="w-[16%]">Telefone</Th>
                <Th className="w-[16%]">Status</Th>
                <Th className="w-[16%]">Capturado</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {visiveis.map((p) => (
                <LinhaTabela key={p.id}>
                  <Td>
                    <input
                      type="checkbox"
                      checked={selecionados.includes(p.id)}
                      onChange={() => toggle(p.id)}
                      aria-label={`Selecionar ${p.numero_pedido}`}
                    />
                  </Td>
                  <Td className="truncate font-mono text-xs font-medium tabular-nums" title={p.numero_pedido}>
                    {p.numero_pedido}
                  </Td>
                  <Td>
                    <p className="truncate" title={p.cliente_nome || undefined}>
                      {p.cliente_nome || "—"}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground tabular-nums">
                      {p.cpf_cnpj || "—"}
                    </p>
                  </Td>
                  <Td className="truncate font-mono text-xs tabular-nums">{p.telefone || "—"}</Td>
                  <Td>
                    <BadgeStatus>{p.status || "—"}</BadgeStatus>
                  </Td>
                  <Td className="truncate text-xs text-muted-foreground tabular-nums">
                    {formatarDataHora(p.capturado_em || p.data_criacao_pap)}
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

export function ListaTentativasFunil({ itens }: { itens: TentativaFunilWpp[] }) {
  if (itens.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhuma tentativa WhatsApp.
      </p>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AreaTabela>
        <TabelaOperacional className="min-w-0 table-fixed">
          <CabecalhoTabela>
            <tr>
              <Th className="w-[18%]">Telefone</Th>
              <Th className="w-[18%]">Status</Th>
              <Th className="w-[26%]">Etapa</Th>
              <Th className="w-[18%]">Protocolo</Th>
              <Th className="w-[20%]">Início</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((t) => (
              <LinhaTabela key={t.id}>
                <Td className="truncate font-mono text-xs font-medium tabular-nums">
                  {t.telefone}
                </Td>
                <Td>
                  <BadgeStatus>{t.status}</BadgeStatus>
                </Td>
                <Td className="truncate" title={t.etapa_codigo_atual || t.funil_estagio_max || undefined}>
                  {t.etapa_codigo_atual || t.funil_estagio_max || "—"}
                </Td>
                <Td className="truncate font-mono text-xs tabular-nums">
                  {t.protocolo_pap || "—"}
                </Td>
                <Td className="truncate text-xs text-muted-foreground tabular-nums">
                  {formatarDataHora(t.iniciado_em)}
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}

export function ListaMailings({
  slug,
  itens,
}: {
  slug: string;
  itens: MailingLoteResumo[];
}) {
  const [, acaoDisp, pendDisp] = useActionState(async (prev: EstadoAcaoFunil, fd: FormData) => {
    const res = await dispararMailingLote(prev, fd);
    if (res.ok) toast.success(res.detalhe || "Disparo do lote iniciado.");
    else if (res.erro) toast.error(res.erro);
    return res;
  }, INICIAL);

  const [, acaoEleg, pendEleg] = useActionState(async (prev: EstadoAcaoFunil, fd: FormData) => {
    const res = await dispararMailingElegiveis(prev, fd);
    if (res.ok) toast.success(res.detalhe || "Envio de elegíveis iniciado.");
    else if (res.erro) toast.error(res.erro);
    return res;
  }, INICIAL);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          {itens.length} lote(s) de mailing
        </span>
        <div className="flex items-center gap-1.5">
          <form action={acaoEleg}>
            <input type="hidden" name="slug" value={slug} />
            <Button type="submit" tamanho="pequeno" disabled={pendEleg}>
              <Send className="size-3.5" aria-hidden="true" />
              {pendEleg ? "Enviando…" : "Enviar elegíveis"}
            </Button>
          </form>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" tamanho="pequeno" variante="contorno" disabled={pendEleg}>
                Ações
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <form action={acaoEleg} className="w-full">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="incluir_falhas" value="true" />
                  <button
                    type="submit"
                    disabled={pendEleg}
                    className="flex w-full items-center gap-2 text-left"
                  >
                    <RefreshCw className="size-4 text-muted-foreground" aria-hidden="true" />
                    Reenviar falhas
                  </button>
                </form>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum lote de mailing.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional className="min-w-0 table-fixed">
            <CabecalhoTabela>
              <tr>
                <Th className="w-[30%]">Nome</Th>
                <Th className="w-[16%]">Status</Th>
                <Th className="w-[11%] text-right">Contatos</Th>
                <Th className="w-[11%] text-right">Enviados</Th>
                <Th className="w-[18%]">Criado</Th>
                <Th className="w-[14%] text-right">Ações</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.map((m) => (
                <LinhaTabela key={m.id}>
                  <Td className="truncate font-medium" title={m.nome}>
                    {m.nome}
                  </Td>
                  <Td>
                    <BadgeStatus>{m.status}</BadgeStatus>
                  </Td>
                  <Td className="text-right tabular-nums">{m.total_contatos ?? 0}</Td>
                  <Td className="text-right tabular-nums">{m.total_enviados ?? 0}</Td>
                  <Td className="truncate text-xs text-muted-foreground tabular-nums">
                    {formatarDataHora(m.criado_em)}
                  </Td>
                  <Td className="text-right">
                    <form action={acaoDisp} className="inline">
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="lote_id" value={m.id} />
                      <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendDisp}>
                        Disparar
                      </Button>
                    </form>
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

export function ListaRepescagemGenerica({
  slug,
  aba,
  titulo,
  itens,
}: {
  slug: string;
  aba: AbaFunil;
  titulo: string;
  itens: Array<Record<string, unknown>>;
}) {
  const { busca, atualizar } = useFiltrosFunilUrl();

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return itens;
    return itens.filter((row) => JSON.stringify(row).toLowerCase().includes(termo));
  }, [itens, busca]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => atualizar({ q: e.target.value })}
              placeholder={`Filtrar ${titulo.toLowerCase()}…`}
              className="h-control-compact w-56 pl-8 text-xs sm:w-64"
            />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {visiveis.length} registro(s)
          </span>
        </div>

        <BarraAcoesFunil slug={slug} aba={aba} />
      </div>

      {visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum registro nesta aba.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional className="min-w-0 table-fixed">
            <CabecalhoTabela>
              <tr>
                <Th className="w-[18%]">ID / Pedido</Th>
                <Th className="w-[36%]">Cliente / CPF</Th>
                <Th className="w-[20%]">Telefone</Th>
                <Th className="w-[26%]">Status / Motivo</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {visiveis.map((row, i) => {
                const id = String(row.id ?? row.numero_pedido ?? row.protocolo ?? i);
                const cliente = String(
                  row.cliente_nome ?? row.nome ?? row.cpf ?? row.cpf_cnpj ?? "—",
                );
                const tel = String(row.telefone ?? row.msisdn ?? row.telefone1 ?? "—");
                const status = String(
                  row.status ?? row.situacao ?? row.motivo_repescagem ?? row.resultado_analise ?? "—",
                );
                return (
                  <LinhaTabela key={id}>
                    <Td className="truncate font-mono text-xs font-medium tabular-nums" title={id}>
                      {id}
                    </Td>
                    <Td className="truncate" title={cliente}>
                      {cliente}
                    </Td>
                    <Td className="truncate font-mono text-xs tabular-nums">{tel}</Td>
                    <Td>
                      <BadgeStatus>{status}</BadgeStatus>
                    </Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}
