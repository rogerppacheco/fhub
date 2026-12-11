"use client";

import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { consultarBiometriaBrPronto } from "@/lib/acoes-auditoria";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  ACAO_INICIAL,
  formatarDataHora,
  nomeStatusTratamento,
  type ContagemStatus,
  type VendaFilaAuditoria,
} from "@/lib/auditoria-modelos";
import { cn } from "@/lib/utils";

function BotaoBiometriaLista({ slug, venda }: { slug: string; venda: VendaFilaAuditoria }) {
  const [estado, acao, pendente] = useActionState(consultarBiometriaBrPronto, ACAO_INICIAL);
  const aprovada = estado.ok
    ? estado.detalhe?.includes("APROVADA")
    : venda.biometria_aprovada;
  const rotulo = pendente
    ? "…"
    : aprovada === true
      ? "Bio ✓"
      : aprovada === false
        ? "Bio ✗"
        : "Bio ?";
  return (
    <form action={acao} className="inline">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="venda_id" value={venda.id} />
      <button
        type="submit"
        disabled={pendente}
        title={estado.detalhe || estado.erro || "Consultar biometria Br Pronto"}
        className={cn(
          "inline-flex h-control-compact items-center rounded-md px-2 text-xs font-medium disabled:opacity-50",
          aprovada === true
            ? "bg-success/12 text-success"
            : aprovada === false
              ? "bg-destructive/12 text-destructive"
              : "bg-muted text-muted-foreground",
        )}
      >
        {rotulo}
      </button>
    </form>
  );
}

type Props = {
  slug: string;
  itens: VendaFilaAuditoria[];
  contagem: ContagemStatus[];
  statusAtual?: string;
  total: number;
  periodoAtual?: string;
  onAbrirAjudaGc?: (vendaId: number) => void;
};

function periodoParaDatas(periodo: string): { dataInicio?: string; dataFim?: string } {
  const hoje = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (periodo === "hoje") return { dataInicio: iso(hoje), dataFim: iso(hoje) };
  if (periodo === "ontem") {
    const ontem = new Date(hoje);
    ontem.setDate(ontem.getDate() - 1);
    return { dataInicio: iso(ontem), dataFim: iso(ontem) };
  }
  if (periodo === "7d") {
    const ini = new Date(hoje);
    ini.setDate(ini.getDate() - 6);
    return { dataInicio: iso(ini), dataFim: iso(hoje) };
  }
  return {};
}

export function ListaFilaAuditoria({
  slug,
  itens,
  contagem,
  statusAtual = "",
  total,
  periodoAtual = "",
  onAbrirAjudaGc,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [busca, setBusca] = useState("");
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.id} ${item.cliente_nome_razao_social ?? ""} ${item.cliente_cpf_cnpj ?? ""} ${item.telefone1 ?? ""} ${item.plano_nome ?? ""} ${item.vendedor_nome ?? ""} ${item.ordem_servico ?? ""}`,
      ).includes(termo),
  );

  const filtrosAtivos =
    (periodoAtual ? 1 : 0) + (statusAtual ? 1 : 0) + (busca.trim() ? 1 : 0);

  function navegar(opts: { status?: string; periodo?: string }) {
    const params = new URLSearchParams();
    const status = opts.status !== undefined ? opts.status : statusAtual;
    const periodo = opts.periodo !== undefined ? opts.periodo : periodoAtual;
    if (status) params.set("status", status);
    if (periodo) params.set("periodo", periodo);
    const { dataInicio, dataFim } = periodoParaDatas(periodo);
    if (dataInicio) params.set("data_inicio", dataInicio);
    if (dataFim) params.set("data_fim", dataFim);
    const query = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/auditoria${query ? `?${query}` : ""}`);
    });
  }

  function filtrarStatus(id: string) {
    navegar({ status: id });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="shrink-0 rounded-lg border border-border bg-card">
        <button
          type="button"
          className="flex h-control-compact w-full items-center gap-2 px-3 text-sm font-medium"
          aria-expanded={filtrosAbertos}
          onClick={() => setFiltrosAbertos((aberto) => !aberto)}
        >
          <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
          Filtros
          {!filtrosAbertos && filtrosAtivos > 0 ? (
            <Badge tom="marca">
              {filtrosAtivos} {filtrosAtivos === 1 ? "ativo" : "ativos"}
            </Badge>
          ) : null}
          <ChevronDown
            className={cn(
              "ml-auto size-4 text-muted-foreground transition-transform",
              filtrosAbertos && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>

        {filtrosAbertos ? (
          <div className="flex flex-col gap-2 border-t border-border px-3 py-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "", rotulo: "Todos" },
                  { id: "hoje", rotulo: "Hoje" },
                  { id: "ontem", rotulo: "Ontem" },
                  { id: "7d", rotulo: "7 dias" },
                ] as const
              ).map((p) => (
                <Button
                  key={p.id || "todos"}
                  type="button"
                  tamanho="pequeno"
                  variante={periodoAtual === p.id ? "primario" : "contorno"}
                  disabled={pendente}
                  onClick={() => navegar({ periodo: p.id })}
                >
                  {p.rotulo}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                tamanho="pequeno"
                variante={!statusAtual ? "primario" : "contorno"}
                disabled={pendente}
                onClick={() => filtrarStatus("")}
              >
                Todos ({total})
              </Button>
              {contagem.map((chip) => {
                const id = chip.id == null ? "" : String(chip.id);
                const ativo = statusAtual === id && id !== "";
                return (
                  <Button
                    key={`${chip.nome}-${id || "x"}`}
                    type="button"
                    tamanho="pequeno"
                    variante={ativo ? "primario" : "contorno"}
                    disabled={pendente || !id}
                    onClick={() => id && filtrarStatus(id)}
                  >
                    {chip.nome} ({chip.qtd})
                  </Button>
                );
              })}
            </div>

            {itens.length > 0 ? (
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar na fila"
                  aria-label="Buscar na fila de auditoria"
                  className="h-control-compact pl-8"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma venda pendente na fila de auditoria.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum resultado para “{busca.trim()}”.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr className="text-left">
                <Th>#</Th>
                <Th>Cliente</Th>
                <Th>Plano</Th>
                <Th>Status</Th>
                <Th>Auditor</Th>
                <Th>Criada em</Th>
                <Th>Bio</Th>
                <Th>Ação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {visiveis.map((venda) => {
                const status = nomeStatusTratamento(venda);
                return (
                  <LinhaTabela key={venda.id} className={cn(pendente && "opacity-70")}>
                    <Td className="tabular-nums">
                      <Link
                        href={`/t/${slug}/auditoria/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.id}
                      </Link>
                    </Td>
                    <Td>
                      <Link
                        href={`/t/${slug}/auditoria/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.cliente_nome_razao_social || "—"}
                      </Link>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {venda.cliente_cpf_cnpj || "—"}
                      </p>
                    </Td>
                    <Td>{venda.plano_nome || "—"}</Td>
                    <Td>
                      <BadgeStatus>{status}</BadgeStatus>
                    </Td>
                    <Td className="text-muted-foreground">{venda.auditor_atual_nome || "—"}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {formatarDataHora(venda.data_criacao)}
                    </Td>
                    <Td>
                      <BotaoBiometriaLista slug={slug} venda={venda} />
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Button asChild tamanho="pequeno">
                          <Link href={`/t/${slug}/auditoria/${venda.id}`}>
                            {venda.auditor_atual_id ? "Continuar" : "Auditar"}
                          </Link>
                        </Button>
                        {onAbrirAjudaGc ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="contorno"
                            onClick={() => onAbrirAjudaGc(venda.id)}
                          >
                            Ajuda GC
                          </Button>
                        ) : (
                          <Button asChild tamanho="pequeno" variante="contorno">
                            <Link href={`/t/${slug}/auditoria/${venda.id}?ajuda=1`}>
                              Ajuda GC
                            </Link>
                          </Button>
                        )}
                      </div>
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
