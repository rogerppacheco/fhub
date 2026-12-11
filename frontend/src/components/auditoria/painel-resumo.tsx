import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import type { ResumoAuditoria } from "@/lib/auditoria-modelos";

type Props = { resumo: ResumoAuditoria };

export function PainelResumo({ resumo }: Props) {
  const cards = [
    { rotulo: "Vendas no mês", valor: resumo.total_vendas_mes },
    { rotulo: "Envios de resumo", valor: resumo.total_envios_resumo },
    { rotulo: "Confirmações", valor: resumo.total_confirmacoes },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="shrink-0 text-sm text-muted-foreground">
        Período {resumo.periodo.mes_ano} ({resumo.periodo.primeiro_dia} a{" "}
        {resumo.periodo.ultimo_dia}).
      </p>

      <div className="grid shrink-0 gap-2 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.rotulo} className="rounded-lg border border-border bg-card px-3 py-2.5">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{card.rotulo}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{card.valor}</p>
          </div>
        ))}
      </div>

      {resumo.lista_por_bo.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Sem ranking de backoffice neste período.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Backoffice</Th>
                <Th>Tratou</Th>
                <Th>Enviou</Th>
                <Th>Confirmaram</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {resumo.lista_por_bo.map((linha) => (
                <LinhaTabela key={linha.username}>
                  <Td className="font-medium">{linha.username}</Td>
                  <Td className="tabular-nums">{linha.tratou}</Td>
                  <Td className="tabular-nums">{linha.enviou}</Td>
                  <Td className="tabular-nums">{linha.confirmaram}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}
