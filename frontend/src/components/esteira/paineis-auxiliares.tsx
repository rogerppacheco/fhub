"use client";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";

type Props = { dados: Record<string, unknown> };

export function PainelGestaoAproveitamento({ dados }: Props) {
  const kpis = (dados.kpis as Record<string, unknown>) || dados;
  const porVendedor = Array.isArray(dados.por_vendedor)
    ? (dados.por_vendedor as Array<Record<string, unknown>>)
    : [];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { rotulo: "Abertas", valor: kpis.abertas ?? kpis.qtd_abertas },
          { rotulo: "Instaladas", valor: kpis.instaladas ?? kpis.qtd_instaladas },
          { rotulo: "Aproveitamento", valor: kpis.aproveitamento ?? kpis.pct_aproveitamento },
          { rotulo: "Pendências", valor: kpis.pendencias ?? kpis.qtd_pendencias },
        ].map((c) => (
          <div key={c.rotulo} className="rounded-lg border border-border bg-card px-3 py-2.5">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{c.rotulo}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{fmt(c.valor)}</p>
          </div>
        ))}
      </div>
      {porVendedor.length > 0 ? (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Vendedor</Th>
                <Th>Abertas</Th>
                <Th>Instaladas</Th>
                <Th>%</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {porVendedor.map((l, i) => (
                <LinhaTabela key={i}>
                  <Td>{String(l.vendedor_nome ?? l.nome ?? "—")}</Td>
                  <Td className="tabular-nums">{fmt(l.abertas)}</Td>
                  <Td className="tabular-nums">{fmt(l.instaladas)}</Td>
                  <Td className="tabular-nums">{fmt(l.aproveitamento ?? l.pct)}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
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
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <section className="flex min-h-0 flex-1 flex-col gap-2">
        <h2 className="shrink-0 text-sm font-semibold">Lista para tratamento</h2>
        {itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum churn neste filtro.</p>
        ) : (
          <AreaTabela>
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Cliente / CPF</Th>
                  <Th>Motivo</Th>
                  <Th>Débito Nio</Th>
                  <Th>Venda CRM</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.slice(0, 100).map((l, i) => (
                  <LinhaTabela key={i}>
                    <Td>
                      <div className="font-medium">{String(l.cliente ?? l.nome ?? "—")}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {String(l.cpf ?? l.documento ?? "")}
                      </div>
                    </Td>
                    <Td>
                      <BadgeStatus>{String(l.DS_MOTIVO_RETIRADA ?? l.motivo ?? "—")}</BadgeStatus>
                    </Td>
                    <Td>{String(l.situacao_debito ?? l.debito_situacao ?? "—")}</Td>
                    <Td className="tabular-nums">{String(l.venda_id ?? l.crm_venda_id ?? "—")}</Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        )}
      </section>
      {ranking.length > 0 ? (
        <section className="shrink-0">
          <h2 className="mb-2 text-sm font-semibold">Ranking consultores</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {ranking.map((r, i) => (
              <li key={i} className="flex justify-between px-3 py-2 text-sm">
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid shrink-0 gap-2 sm:grid-cols-3">
        <CardKpi rotulo="Sessões" valor={esteira.qtd ?? metricas.total_sessoes} />
        <CardKpi rotulo="Tempo médio (s)" valor={esteira.media_segundos ?? esteira.media} />
        <CardKpi rotulo="Data" valor={dados.data_ref ?? "hoje"} />
      </div>
      {linhas.length > 0 ? (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Usuário</Th>
                <Th>Sessões</Th>
                <Th>Média (s)</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {linhas.map((l, i) => (
                <LinhaTabela key={i}>
                  <Td>{String(l.usuario_nome ?? l.nome ?? "—")}</Td>
                  <Td className="tabular-nums">{fmt(l.qtd)}</Td>
                  <Td className="tabular-nums">{fmt(l.media_segundos ?? l.media)}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      ) : (
        <p className="text-sm text-muted-foreground">Sem sessões ESTEIRA neste dia.</p>
      )}
    </div>
  );
}

function CardKpi({ rotulo, valor }: { rotulo: string; valor: unknown }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{fmt(valor)}</p>
    </div>
  );
}

function fmt(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  return String(v);
}
