import type { ResumoAuditoria } from "@/lib/auditoria-modelos";

type Props = { resumo: ResumoAuditoria };

export function PainelResumo({ resumo }: Props) {
  const cards = [
    { rotulo: "Vendas no mês", valor: resumo.total_vendas_mes },
    { rotulo: "Envios de resumo", valor: resumo.total_envios_resumo },
    { rotulo: "Confirmações", valor: resumo.total_confirmacoes },
  ];

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        Período {resumo.periodo.mes_ano} ({resumo.periodo.primeiro_dia} a{" "}
        {resumo.periodo.ultimo_dia}).
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.rotulo}
            className="rounded-2xl border border-border bg-card px-5 py-4 shadow-xs"
          >
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{card.rotulo}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{card.valor}</p>
          </div>
        ))}
      </div>

      {resumo.lista_por_bo.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Sem ranking de backoffice neste período.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Backoffice
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Tratou
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Enviou
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Confirmaram
                  </th>
                </tr>
              </thead>
              <tbody>
                {resumo.lista_por_bo.map((linha) => (
                  <tr key={linha.username} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5 font-medium">{linha.username}</td>
                    <td className="px-5 py-3.5 tabular-nums">{linha.tratou}</td>
                    <td className="px-5 py-3.5 tabular-nums">{linha.enviou}</td>
                    <td className="px-5 py-3.5 tabular-nums">{linha.confirmaram}</td>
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
