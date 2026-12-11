import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import {
  formatarDataHora,
  type DemandaInclusao,
} from "@/lib/auditoria-modelos";

type Props = { itens: DemandaInclusao[] };

export function PainelInclusao({ itens }: Props) {
  if (itens.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhuma demanda de inclusão/viabilidade pendente.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Protocolo</Th>
              <Th>Status</Th>
              <Th>Endereço</Th>
              <Th>Solicitante</Th>
              <Th>Criada em</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((d) => (
              <LinhaTabela key={d.id}>
                <Td className="font-medium tabular-nums">{d.protocolo}</Td>
                <Td>
                  <BadgeStatus>{d.status}</BadgeStatus>
                </Td>
                <Td>
                  <span>{[d.logradouro, d.numero].filter(Boolean).join(", ") || "—"}</span>
                  <p className="text-xs text-muted-foreground">
                    {[d.cidade, d.uf, d.cep].filter(Boolean).join(" · ") || "—"}
                  </p>
                </Td>
                <Td>
                  {d.solicitante_nome || "—"}
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {d.telefone_solicitante || ""}
                  </p>
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {formatarDataHora(d.criado_em)}
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}
