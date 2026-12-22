"use client";

import { useActionState, useMemo, useState } from "react";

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
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { Button } from "@/components/ui/button";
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

export function ListaHistoricoPap({
  slug,
  aba,
  itens,
}: {
  slug: string;
  aba: AbaFunil;
  itens: PedidoHistoricoPap[];
}) {
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [soElegiveis, setSoElegiveis] = useState(false);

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

  const filtrosAtivos = (busca.trim() ? 1 : 0) + (soElegiveis ? 1 : 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <BarraAcoesFunil slug={slug} aba={aba} selecionados={selecionados} />
      <BarraFiltros ativos={filtrosAtivos}>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar pedido, CPF, telefone…"
            className="h-control-compact max-w-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={soElegiveis}
              onChange={(e) => setSoElegiveis(e.target.checked)}
            />
            Só elegíveis WPP
          </label>
          <span className="text-sm text-muted-foreground">{visiveis.length} registro(s)</span>
        </div>
      </BarraFiltros>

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
  const [estDisp, acaoDisp, pendDisp] = useActionState(dispararMailingLote, INICIAL);
  const [estEleg, acaoEleg, pendEleg] = useActionState(dispararMailingElegiveis, INICIAL);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap gap-1.5">
        <form action={acaoEleg}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" disabled={pendEleg}>
            {pendEleg ? "Enviando…" : "Enviar elegíveis"}
          </Button>
        </form>
        <form action={acaoEleg}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="incluir_falhas" value="true" />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendEleg}>
            Reenviar falhas
          </Button>
        </form>
      </div>
      {estDisp.erro || estEleg.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estDisp.erro || estEleg.erro}
        </p>
      ) : null}
      {estDisp.ok || estEleg.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estDisp.detalhe || estEleg.detalhe}
        </p>
      ) : null}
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
  const [busca, setBusca] = useState("");
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return itens;
    return itens.filter((row) => JSON.stringify(row).toLowerCase().includes(termo));
  }, [itens, busca]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <BarraAcoesFunil slug={slug} aba={aba} />
      <BarraFiltros ativos={busca.trim() ? 1 : 0}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">{titulo}</h2>
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar…"
            className="h-control-compact max-w-sm"
          />
          <span className="text-sm text-muted-foreground">{visiveis.length} registro(s)</span>
        </div>
      </BarraFiltros>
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
