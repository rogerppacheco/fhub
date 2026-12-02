"use client";

import { Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  formatarDataHora,
  type MailingLoteResumo,
  type PedidoHistoricoPap,
  type TentativaFunilWpp,
} from "@/lib/funil-modelos";

export function ListaHistoricoPap({ itens }: { itens: PedidoHistoricoPap[] }) {
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = useMemo(
    () =>
      itens.filter(
        (item) =>
          termo === "" ||
          semAcentos(
            `${item.numero_pedido} ${item.tipo_venda ?? ""} ${item.pdv ?? ""} ${item.status ?? ""}`,
          ).includes(termo),
      ),
    [itens, termo],
  );

  return (
    <PainelLista
      busca={busca}
      setBusca={setBusca}
      total={itens.length}
      filtrados={visiveis.length}
      vazio="Nenhum pedido do histórico PAP nesta empresa."
      placeholder="Buscar pedido PAP"
    >
      {visiveis.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium">{item.numero_pedido}</p>
            <p className="text-sm text-muted-foreground">
              {item.tipo_venda || "—"} · PDV {item.pdv || "—"} · {item.status || "sem status"}
            </p>
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            {formatarDataHora(item.data_criacao_pap || item.capturado_em)}
          </p>
        </li>
      ))}
    </PainelLista>
  );
}

export function ListaTentativasFunil({ itens }: { itens: TentativaFunilWpp[] }) {
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = useMemo(
    () =>
      itens.filter(
        (item) =>
          termo === "" ||
          semAcentos(
            `${item.telefone} ${item.status} ${item.protocolo_pap ?? ""} ${item.etapa_codigo_atual ?? ""}`,
          ).includes(termo),
      ),
    [itens, termo],
  );

  return (
    <PainelLista
      busca={busca}
      setBusca={setBusca}
      total={itens.length}
      filtrados={visiveis.length}
      vazio="Nenhuma tentativa de venda WPP nesta empresa."
      placeholder="Buscar tentativa"
    >
      {visiveis.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium">{item.telefone}</p>
            <p className="text-sm text-muted-foreground">
              {item.status} · {item.funil_estagio_max || "—"} ·{" "}
              {item.etapa_codigo_atual || "sem etapa"}
              {item.protocolo_pap ? ` · ${item.protocolo_pap}` : ""}
            </p>
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            {formatarDataHora(item.iniciado_em)}
          </p>
        </li>
      ))}
    </PainelLista>
  );
}

export function ListaMailings({ itens }: { itens: MailingLoteResumo[] }) {
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = useMemo(
    () =>
      itens.filter(
        (item) =>
          termo === "" ||
          semAcentos(`${item.nome} ${item.status} ${item.tipo_layout ?? ""}`).includes(termo),
      ),
    [itens, termo],
  );

  return (
    <PainelLista
      busca={busca}
      setBusca={setBusca}
      total={itens.length}
      filtrados={visiveis.length}
      vazio="Nenhum lote de mailing nesta empresa."
      placeholder="Buscar mailing"
    >
      {visiveis.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium">{item.nome}</p>
            <p className="text-sm text-muted-foreground">
              {item.status} · {item.tipo_layout || "—"} · {item.total_enviados ?? 0}/
              {item.total_validos ?? item.total_contatos ?? 0} enviados
            </p>
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            {formatarDataHora(item.criado_em)}
          </p>
        </li>
      ))}
    </PainelLista>
  );
}

function PainelLista({
  busca,
  setBusca,
  total,
  filtrados,
  vazio,
  placeholder,
  children,
}: {
  busca: string;
  setBusca: (v: string) => void;
  total: number;
  filtrados: number;
  vazio: string;
  placeholder: string;
  children: ReactNode;
}) {
  if (total === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        {vazio}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="relative w-full sm:max-w-xs">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={placeholder}
          className="h-10 pl-10"
        />
      </div>
      {filtrados === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum resultado para a busca.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {children}
        </ul>
      )}
    </div>
  );
}
