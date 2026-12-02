"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { ModalBoasVindas } from "@/components/vendas/modal-boas-vindas";
import { ModalReemissao } from "@/components/vendas/modal-reemissao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  classificarMeiHistorico,
  corrigirRazaoSocialCnpj,
  excluirVenda,
  reenviarWhatsappAprovacao,
} from "@/lib/acoes-vendas";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  ABAS_VENDAS,
  ACAO_VENDA_INICIAL,
  PILLS_ESTEIRA,
  formatarData,
  formatarDataHora,
  nomeDoPlano,
  nomeDoStatusEsteira,
  nomeDoStatusTratamento,
  rotuloPeriodo,
  type AbaVendas,
  type PillEsteira,
  type VendaResumo,
} from "@/lib/vendas-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  itens: VendaResumo[];
  podeCriar: boolean;
  abaAtual: AbaVendas;
  statusAtual: PillEsteira | string;
  buscaAtual?: string;
  dataInicio?: string;
  dataFim?: string;
  podeExportar?: boolean;
  podeMei?: boolean;
};

export function ListaDeVendas({
  slug,
  itens,
  podeCriar,
  abaAtual,
  statusAtual,
  buscaAtual = "",
  dataInicio = "",
  dataFim = "",
  podeExportar = false,
  podeMei = false,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [buscaLocal, setBuscaLocal] = useState(buscaAtual);
  const [di, setDi] = useState(dataInicio);
  const [df, setDf] = useState(dataFim);
  const [reemissaoId, setReemissaoId] = useState<number | null>(null);
  const [boasVindas, setBoasVindas] = useState(false);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirVenda, ACAO_VENDA_INICIAL);
  const [estWpp, acaoWpp, pendWpp] = useActionState(reenviarWhatsappAprovacao, ACAO_VENDA_INICIAL);
  const [estMei, acaoMei, pendMei] = useActionState(classificarMeiHistorico, ACAO_VENDA_INICIAL);
  const [estRazao, acaoRazao, pendRazao] = useActionState(corrigirRazaoSocialCnpj, ACAO_VENDA_INICIAL);

  const termo = semAcentos(buscaLocal.trim());
  const visiveis =
    termo.length < 2
      ? itens
      : itens.filter((item) =>
          semAcentos(
            `${item.id} ${item.cliente_nome_razao_social} ${item.cliente_cpf_cnpj} ${item.telefone1 ?? ""} ${nomeDoPlano(item)} ${item.vendedor_nome ?? ""} ${item.ordem_servico ?? ""}`,
          ).includes(termo),
        );

  function navegar(opts: {
    aba?: AbaVendas;
    status?: string;
    search?: string;
    data_inicio?: string;
    data_fim?: string;
  }) {
    const params = new URLSearchParams();
    const aba = opts.aba ?? abaAtual;
    if (aba !== "minhas") params.set("aba", aba);
    const status = opts.status !== undefined ? opts.status : statusAtual;
    if (status) params.set("status", status);
    const search = opts.search !== undefined ? opts.search : buscaLocal;
    if (search.trim().length >= 2) params.set("search", search.trim());
    const ini = opts.data_inicio !== undefined ? opts.data_inicio : di;
    const fim = opts.data_fim !== undefined ? opts.data_fim : df;
    if (ini) params.set("data_inicio", ini);
    if (fim) params.set("data_fim", fim);
    const q = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/vendas${q ? `?${q}` : ""}`);
    });
  }

  function exportar(baseCompleta = false) {
    const params = new URLSearchParams({
      view: abaAtual === "equipe" ? "geral" : "minhas_vendas",
    });
    if (statusAtual) params.set("status", statusAtual);
    if (buscaLocal.trim().length >= 2) params.set("search", buscaLocal.trim());
    if (di) params.set("data_inicio", di);
    if (df) params.set("data_fim", df);
    if (baseCompleta) params.set("base_completa", "1");
    window.open(`/t/${slug}/vendas/exportar?${params}`, "_blank");
  }

  const contagens = {
    "": itens.length,
    PENDENC: itens.filter((v) => (v.status_esteira_nome || "").toUpperCase().includes("PENDEN")).length,
    AGENDADO: itens.filter((v) => (v.status_esteira_nome || "").toUpperCase() === "AGENDADO").length,
    INSTALADA: itens.filter((v) => (v.status_esteira_nome || "").toUpperCase() === "INSTALADA").length,
    CANCELAD: itens.filter((v) => (v.status_esteira_nome || "").toUpperCase().includes("CANCELAD")).length,
  };

  return (
    <div className="flex flex-col gap-5">
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px" aria-label="Visões de vendas">
        {ABAS_VENDAS.map((aba) => (
          <button
            key={aba.valor}
            type="button"
            disabled={pendente}
            onClick={() => navegar({ aba: aba.valor })}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
              abaAtual === aba.valor
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {aba.rotulo}
          </button>
        ))}
      </nav>

      {abaAtual !== "dashboard" ? (
        <>
          <div className="flex flex-wrap gap-2">
            {PILLS_ESTEIRA.map((p) => (
              <Button
                key={p.valor || "todos"}
                type="button"
                tamanho="pequeno"
                variante={statusAtual === p.valor ? "primario" : "contorno"}
                disabled={pendente}
                onClick={() => navegar({ status: p.valor })}
              >
                {p.rotulo} ({contagens[p.valor as keyof typeof contagens] ?? 0})
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={buscaLocal}
                onChange={(e) => setBuscaLocal(e.target.value)}
                placeholder="CPF, nome, O.S., telefone"
                className="h-10 pl-10"
                aria-label="Buscar vendas"
              />
            </div>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Início
              <Input type="date" value={di} onChange={(e) => setDi(e.target.value)} className="h-10" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Fim
              <Input type="date" value={df} onChange={(e) => setDf(e.target.value)} className="h-10" />
            </label>
            <Button type="button" onClick={() => navegar({ search: buscaLocal, data_inicio: di, data_fim: df })}>
              Filtrar
            </Button>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {podeCriar ? (
                <Button asChild>
                  <Link href={`/t/${slug}/vendas/nova`}>
                    <Plus aria-hidden="true" />
                    Nova venda
                  </Link>
                </Button>
              ) : null}
              <Button type="button" variante="contorno" onClick={() => setBoasVindas(true)}>
                Boas Vindas
              </Button>
              {podeExportar ? (
                <>
                  <Button type="button" variante="contorno" onClick={() => exportar(false)}>
                    Excel filtro
                  </Button>
                  <Button type="button" variante="contorno" onClick={() => exportar(true)}>
                    Baixar base
                  </Button>
                </>
              ) : null}
              {podeMei ? (
                <>
                  <form action={acaoMei}>
                    <input type="hidden" name="slug" value={slug} />
                    <Button type="submit" variante="contorno" disabled={pendMei}>
                      Classificar CNPJs
                    </Button>
                  </form>
                  <form action={acaoRazao}>
                    <input type="hidden" name="slug" value={slug} />
                    <Button type="submit" variante="contorno" disabled={pendRazao}>
                      Corrigir razões
                    </Button>
                  </form>
                </>
              ) : null}
            </div>
          </div>

          {estExcluir.erro || estWpp.erro || estMei.erro || estRazao.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {estExcluir.erro || estWpp.erro || estMei.erro || estRazao.erro}
            </p>
          ) : null}
          {estExcluir.ok || estWpp.ok || estMei.ok || estRazao.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              {estExcluir.detalhe || estWpp.detalhe || estMei.detalhe || estRazao.detalhe}
            </p>
          ) : null}

          {itens.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
              <p className="max-w-md text-sm text-muted-foreground">
                Nenhuma venda neste filtro. Cadastre a primeira ou ajuste o período.
              </p>
              {podeCriar ? (
                <Button asChild>
                  <Link href={`/t/${slug}/vendas/nova`}>Nova venda</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                      <th className="px-4 py-3 font-medium">#</th>
                      <th className="px-4 py-3 font-medium">Data</th>
                      <th className="px-4 py-3 font-medium">Cliente</th>
                      <th className="px-4 py-3 font-medium">Vendedor</th>
                      <th className="px-4 py-3 font-medium">Plano</th>
                      <th className="px-4 py-3 font-medium">O.S.</th>
                      <th className="px-4 py-3 font-medium">Agendamento</th>
                      <th className="px-4 py-3 font-medium">Auditoria</th>
                      <th className="px-4 py-3 font-medium">Esteira</th>
                      <th className="px-4 py-3 font-medium">Pendência</th>
                      <th className="px-4 py-3 font-medium">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((venda) => {
                      const esteira = (venda.status_esteira_nome || "").toUpperCase();
                      const podeReemitir =
                        esteira.includes("CANCELAD") ||
                        esteira.includes("PENDEN") ||
                        esteira === "INSTALADA";
                      return (
                        <tr key={venda.id} className="border-b border-border last:border-0">
                          <td className="px-4 py-3 tabular-nums">
                            <Link href={`/t/${slug}/vendas/${venda.id}`} className="font-medium hover:underline">
                              {venda.id}
                            </Link>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                            {formatarDataHora(venda.data_criacao)}
                          </td>
                          <td className="px-4 py-3">
                            <Link href={`/t/${slug}/vendas/${venda.id}`} className="font-medium hover:underline">
                              {venda.cliente_nome_razao_social}
                            </Link>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {venda.cliente_cpf_cnpj}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{venda.vendedor_nome || "—"}</td>
                          <td className="px-4 py-3">{nomeDoPlano(venda)}</td>
                          <td className="px-4 py-3 tabular-nums">{venda.ordem_servico || "—"}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {formatarData(venda.data_agendamento)}
                            {venda.periodo_agendamento ? (
                              <span className="ml-1 text-xs text-muted-foreground">
                                {rotuloPeriodo(venda.periodo_agendamento)}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">{nomeDoStatusTratamento(venda)}</td>
                          <td className="px-4 py-3">{nomeDoStatusEsteira(venda)}</td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {venda.motivo_pendencia_nome || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              <Button asChild tamanho="pequeno" variante="contorno">
                                <Link href={`/t/${slug}/vendas/${venda.id}`}>Editar</Link>
                              </Button>
                              <form action={acaoWpp}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="venda_id" value={venda.id} />
                                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendWpp}>
                                  WPP
                                </Button>
                              </form>
                              {podeReemitir ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="contorno"
                                  onClick={() => setReemissaoId(venda.id)}
                                >
                                  Reemissão
                                </Button>
                              ) : null}
                              <form
                                action={acaoExcluir}
                                onSubmit={(e) => {
                                  if (!confirm(`Excluir venda #${venda.id}?`)) e.preventDefault();
                                }}
                              >
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="venda_id" value={venda.id} />
                                <Button type="submit" tamanho="pequeno" variante="perigo" disabled={pendExcluir}>
                                  Excluir
                                </Button>
                              </form>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}

      <ModalReemissao
        slug={slug}
        vendaId={reemissaoId || 0}
        aberto={reemissaoId != null}
        onFechar={() => setReemissaoId(null)}
      />
      <ModalBoasVindas slug={slug} aberto={boasVindas} onFechar={() => setBoasVindas(false)} />
    </div>
  );
}
