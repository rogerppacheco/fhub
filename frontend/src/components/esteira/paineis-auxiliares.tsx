"use client";

type Props = { dados: Record<string, unknown> };

export function PainelGestaoAproveitamento({ dados }: Props) {
  const kpis = (dados.kpis as Record<string, unknown>) || dados;
  const porVendedor = Array.isArray(dados.por_vendedor)
    ? (dados.por_vendedor as Array<Record<string, unknown>>)
    : [];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { rotulo: "Abertas", valor: kpis.abertas ?? kpis.qtd_abertas },
          { rotulo: "Instaladas", valor: kpis.instaladas ?? kpis.qtd_instaladas },
          { rotulo: "Aproveitamento", valor: kpis.aproveitamento ?? kpis.pct_aproveitamento },
          { rotulo: "Pendências", valor: kpis.pendencias ?? kpis.qtd_pendencias },
        ].map((c) => (
          <div key={c.rotulo} className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{c.rotulo}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{fmt(c.valor)}</p>
          </div>
        ))}
      </div>
      {porVendedor.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                <th className="px-4 py-3 font-medium">Vendedor</th>
                <th className="px-4 py-3 font-medium">Abertas</th>
                <th className="px-4 py-3 font-medium">Instaladas</th>
                <th className="px-4 py-3 font-medium">%</th>
              </tr>
            </thead>
            <tbody>
              {porVendedor.map((l, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">{String(l.vendedor_nome ?? l.nome ?? "—")}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(l.abertas)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(l.instaladas)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(l.aproveitamento ?? l.pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sem detalhamento por vendedor neste retorno.</p>
      )}
    </div>
  );
}

export function PainelChurnTratamento({ dados }: Props) {
  const itens = Array.isArray(dados.results)
    ? (dados.results as Array<Record<string, unknown>>)
    : Array.isArray(dados.itens)
      ? (dados.itens as Array<Record<string, unknown>>)
      : [];
  const ranking = Array.isArray(dados.ranking)
    ? (dados.ranking as Array<Record<string, unknown>>)
    : [];
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="mb-3 text-sm font-semibold">Lista para tratamento</h2>
        {itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum churn neste filtro.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                  <th className="px-4 py-3 font-medium">Cliente / CPF</th>
                  <th className="px-4 py-3 font-medium">Motivo</th>
                  <th className="px-4 py-3 font-medium">Débito Nio</th>
                  <th className="px-4 py-3 font-medium">Venda CRM</th>
                </tr>
              </thead>
              <tbody>
                {itens.slice(0, 100).map((l, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{String(l.cliente ?? l.nome ?? "—")}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {String(l.cpf ?? l.documento ?? "")}
                      </div>
                    </td>
                    <td className="px-4 py-3">{String(l.DS_MOTIVO_RETIRADA ?? l.motivo ?? "—")}</td>
                    <td className="px-4 py-3">{String(l.situacao_debito ?? l.debito_situacao ?? "—")}</td>
                    <td className="px-4 py-3 tabular-nums">{String(l.venda_id ?? l.crm_venda_id ?? "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {ranking.length > 0 ? (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Ranking consultores</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {ranking.map((r, i) => (
              <li key={i} className="flex justify-between px-4 py-3 text-sm">
                <span>{String(r.vendedor_nome ?? r.nome ?? "—")}</span>
                <span className="tabular-nums text-muted-foreground">{fmt(r.total ?? r.qtd)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export function PainelTempoEsteira({ dados }: Props) {
  const metricas = (dados.metricas as Record<string, unknown>) || dados;
  const modulos = (metricas.modulos as Record<string, unknown>) || {};
  const esteira = (modulos.ESTEIRA as Record<string, unknown>) || metricas;
  const linhas = Array.isArray(esteira.linhas)
    ? (esteira.linhas as Array<Record<string, unknown>>)
    : [];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <CardKpi rotulo="Sessões" valor={esteira.qtd ?? metricas.total_sessoes} />
        <CardKpi rotulo="Tempo médio (s)" valor={esteira.media_segundos ?? esteira.media} />
        <CardKpi rotulo="Data" valor={dados.data_ref ?? "hoje"} />
      </div>
      {linhas.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                <th className="px-4 py-3 font-medium">Usuário</th>
                <th className="px-4 py-3 font-medium">Sessões</th>
                <th className="px-4 py-3 font-medium">Média (s)</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">{String(l.usuario_nome ?? l.nome ?? "—")}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(l.qtd)}</td>
                  <td className="px-4 py-3 tabular-nums">{fmt(l.media_segundos ?? l.media)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sem sessões ESTEIRA neste dia.</p>
      )}
    </div>
  );
}

function CardKpi({ rotulo, valor }: { rotulo: string; valor: unknown }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{rotulo}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{fmt(valor)}</p>
    </div>
  );
}

function fmt(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  return String(v);
}
