"use client";

import { useMemo, useState } from "react";

import { BarraAcoesFunil } from "@/components/funil/barra-acoes";
import { Input } from "@/components/ui/input";
import {
  formatarDataHora,
  type AbaFunil,
  type MailingLoteResumo,
  type PedidoHistoricoPap,
  type TentativaFunilWpp,
} from "@/lib/funil-modelos";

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

  return (
    <div className="flex flex-col gap-4">
      <BarraAcoesFunil slug={slug} aba={aba} selecionados={selecionados} />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pedido, CPF, telefone…"
          className="h-9 max-w-sm"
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

      {visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum pedido nesta aba.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selecionados.length === visiveis.length && visiveis.length > 0}
                    onChange={toggleTodos}
                    aria-label="Selecionar todos"
                  />
                </th>
                <th className="px-3 py-2 text-left">Pedido</th>
                <th className="px-3 py-2 text-left">Cliente</th>
                <th className="px-3 py-2 text-left">Telefone</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Capturado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visiveis.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selecionados.includes(p.id)}
                      onChange={() => toggle(p.id)}
                      aria-label={`Selecionar ${p.numero_pedido}`}
                    />
                  </td>
                  <td className="px-3 py-2 font-medium">{p.numero_pedido}</td>
                  <td className="px-3 py-2">
                    <p>{p.cliente_nome || "—"}</p>
                    <p className="text-xs text-muted-foreground">{p.cpf_cnpj || "—"}</p>
                  </td>
                  <td className="px-3 py-2">{p.telefone || "—"}</td>
                  <td className="px-3 py-2">{p.status || "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {formatarDataHora(p.capturado_em || p.data_criacao_pap)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ListaTentativasFunil({ itens }: { itens: TentativaFunilWpp[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      {itens.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma tentativa WhatsApp.
        </p>
      ) : (
        <table className="min-w-full text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Telefone</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Etapa</th>
              <th className="px-3 py-2 text-left">Protocolo</th>
              <th className="px-3 py-2 text-left">Início</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {itens.map((t) => (
              <tr key={t.id}>
                <td className="px-3 py-2 font-medium">{t.telefone}</td>
                <td className="px-3 py-2">{t.status}</td>
                <td className="px-3 py-2">{t.etapa_codigo_atual || t.funil_estagio_max || "—"}</td>
                <td className="px-3 py-2">{t.protocolo_pap || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {formatarDataHora(t.iniciado_em)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function ListaMailings({ itens }: { itens: MailingLoteResumo[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      {itens.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum lote de mailing.
        </p>
      ) : (
        <table className="min-w-full text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Nome</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-right">Contatos</th>
              <th className="px-3 py-2 text-right">Enviados</th>
              <th className="px-3 py-2 text-left">Criado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {itens.map((m) => (
              <tr key={m.id}>
                <td className="px-3 py-2 font-medium">{m.nome}</td>
                <td className="px-3 py-2">{m.status}</td>
                <td className="px-3 py-2 text-right tabular-nums">{m.total_contatos ?? 0}</td>
                <td className="px-3 py-2 text-right tabular-nums">{m.total_enviados ?? 0}</td>
                <td className="px-3 py-2 text-muted-foreground">
                  {formatarDataHora(m.criado_em)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
