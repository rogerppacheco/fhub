"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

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
          "rounded-md px-2 py-0.5 text-xs font-medium disabled:opacity-50",
          aprovada === true
            ? "bg-emerald-100 text-emerald-800"
            : aprovada === false
              ? "bg-red-100 text-red-800"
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
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.id} ${item.cliente_nome_razao_social ?? ""} ${item.cliente_cpf_cnpj ?? ""} ${item.telefone1 ?? ""} ${item.plano_nome ?? ""} ${item.vendedor_nome ?? ""} ${item.ordem_servico ?? ""}`,
      ).includes(termo),
  );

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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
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

      <div className="flex flex-wrap gap-2">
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
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar na fila"
            aria-label="Buscar na fila de auditoria"
            className="h-10 pl-10"
          />
        </div>
      ) : null}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma venda pendente na fila de auditoria.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Nenhum resultado para “{busca.trim()}”.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    #
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Cliente
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Plano
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Auditor
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Criada em
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Bio
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((venda) => (
                  <tr
                    key={venda.id}
                    className={cn("border-b border-border last:border-0", pendente && "opacity-70")}
                  >
                    <td className="px-5 py-3.5 tabular-nums">
                      <Link
                        href={`/t/${slug}/auditoria/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.id}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/t/${slug}/auditoria/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.cliente_nome_razao_social || "—"}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {venda.cliente_cpf_cnpj || "—"}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">{venda.plano_nome || "—"}</td>
                    <td className="px-5 py-3.5">{nomeStatusTratamento(venda)}</td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {venda.auditor_atual_nome || "—"}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                      {formatarDataHora(venda.data_criacao)}
                    </td>
                    <td className="px-5 py-3.5">
                      <BotaoBiometriaLista slug={slug} venda={venda} />
                    </td>
                    <td className="px-5 py-3.5">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
