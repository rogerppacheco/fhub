"use client";

import { useMemo, useState, useTransition } from "react";

import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ABAS = [
  { valor: "financeiro", rotulo: "Financeiro (Presença)" },
  { valor: "campanhas", rotulo: "Resultado de campanhas" },
];

type Props = {
  slug: string;
  aba: string;
  campanhas: Array<Record<string, unknown>>;
  relatorioFinanceiro: Record<string, unknown> | null;
  resultadoCampanha: Record<string, unknown> | null;
  dataInicio?: string;
  dataFim?: string;
  campanhaId?: string;
};

export function SecaoRelatorios({
  slug,
  aba,
  campanhas,
  relatorioFinanceiro,
  resultadoCampanha,
  dataInicio = "",
  dataFim = "",
  campanhaId = "",
}: Props) {
  const ativa = ABAS.some((a) => a.valor === aba) ? aba : "financeiro";
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Relatórios</h2>
      <SubtabsGovernanca slug={slug} secao="relatorios" abas={ABAS} aba={ativa} />
      {ativa === "financeiro" ? (
        <AbaFinanceiro
          slug={slug}
          dataInicio={dataInicio}
          dataFim={dataFim}
          dados={relatorioFinanceiro}
        />
      ) : (
        <AbaCampanhas
          slug={slug}
          campanhas={campanhas}
          campanhaId={campanhaId}
          resultado={resultadoCampanha}
        />
      )}
    </div>
  );
}

function AbaFinanceiro({
  slug,
  dataInicio,
  dataFim,
  dados,
}: {
  slug: string;
  dataInicio: string;
  dataFim: string;
  dados: Record<string, unknown> | null;
}) {
  const [inicio, setInicio] = useState(dataInicio);
  const [fim, setFim] = useState(dataFim);
  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (inicio) p.set("data_inicio", inicio);
    if (fim) p.set("data_fim", fim);
    return p.toString();
  }, [inicio, fim]);

  const linhas = useMemo(() => {
    if (!dados) return [] as Array<Record<string, unknown>>;
    if (Array.isArray(dados)) return dados as Array<Record<string, unknown>>;
    if (Array.isArray(dados.results)) return dados.results as Array<Record<string, unknown>>;
    if (Array.isArray(dados.itens)) return dados.itens as Array<Record<string, unknown>>;
    return [];
  }, [dados]);

  return (
    <div className="flex flex-col gap-3">
      <form className="flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="secao" value="relatorios" />
        <input type="hidden" name="aba" value="financeiro" />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Início</span>
          <Input type="date" name="data_inicio" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Fim</span>
          <Input type="date" name="data_fim" value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
        <Button type="submit" tamanho="pequeno">
          Pesquisar
        </Button>
        <a href={`/t/${slug}/governanca/relatorio-financeiro-excel?${qs}`}>
          <Button type="button" tamanho="pequeno" variante="contorno">
            Baixar Excel
          </Button>
        </a>
      </form>

      {!dados ? (
        <p className="text-sm text-muted-foreground">Informe o período e pesquise.</p>
      ) : linhas.length === 0 ? (
        <pre className="overflow-auto rounded-2xl border border-border bg-card p-4 text-xs">
          {JSON.stringify(dados, null, 2)}
        </pre>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                {Object.keys(linhas[0] ?? {}).slice(0, 8).map((k) => (
                  <th key={k} className="px-3 py-2 font-medium">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  {Object.keys(linhas[0] ?? {})
                    .slice(0, 8)
                    .map((k) => (
                      <td key={k} className="px-3 py-2">
                        {String(linha[k] ?? "—")}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AbaCampanhas({
  slug,
  campanhas,
  campanhaId,
  resultado,
}: {
  slug: string;
  campanhas: Array<Record<string, unknown>>;
  campanhaId: string;
  resultado: Record<string, unknown> | null;
}) {
  const [id, setId] = useState(campanhaId);
  const [, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-wrap items-end gap-2"
        method="get"
        onSubmit={() => start(() => undefined)}
      >
        <input type="hidden" name="secao" value="relatorios" />
        <input type="hidden" name="aba" value="campanhas" />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Campanha</span>
          <select
            name="campanha_id"
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="h-11 min-w-64 rounded-lg border border-border bg-background px-2 text-sm"
            required
          >
            <option value="">Selecione…</option>
            {campanhas.map((c) => (
              <option key={String(c.id)} value={String(c.id)}>
                {String(c.nome)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" tamanho="pequeno">
          Ver resultado
        </Button>
      </form>
      {resultado ? (
        <pre className="overflow-auto rounded-2xl border border-border bg-card p-4 text-xs">
          {JSON.stringify(resultado, null, 2)}
        </pre>
      ) : campanhaId ? (
        <p className="text-sm text-muted-foreground">Sem resultado para a campanha selecionada.</p>
      ) : (
        <p className="text-sm text-muted-foreground">Selecione uma campanha.</p>
      )}
      {/* mantém slug no escopo tipado */}
      <span className="sr-only">{slug}</span>
    </div>
  );
}
