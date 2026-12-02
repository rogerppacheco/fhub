import {
  formatarDataHora,
  type DemandaInclusao,
} from "@/lib/auditoria-modelos";
import { Badge } from "@/components/ui/badge";

type Props = { itens: DemandaInclusao[] };

export function PainelInclusao({ itens }: Props) {
  if (itens.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhuma demanda de inclusão/viabilidade pendente.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
              <th scope="col" className="px-5 py-3 font-medium">
                Protocolo
              </th>
              <th scope="col" className="px-5 py-3 font-medium">
                Status
              </th>
              <th scope="col" className="px-5 py-3 font-medium">
                Endereço
              </th>
              <th scope="col" className="px-5 py-3 font-medium">
                Solicitante
              </th>
              <th scope="col" className="px-5 py-3 font-medium">
                Criada em
              </th>
            </tr>
          </thead>
          <tbody>
            {itens.map((d) => (
              <tr key={d.id} className="border-b border-border last:border-0">
                <td className="px-5 py-3.5 font-medium tabular-nums">{d.protocolo}</td>
                <td className="px-5 py-3.5">
                  <Badge tom="neutro">{d.status}</Badge>
                </td>
                <td className="px-5 py-3.5">
                  <span>
                    {[d.logradouro, d.numero].filter(Boolean).join(", ") || "—"}
                  </span>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[d.cidade, d.uf, d.cep].filter(Boolean).join(" · ") || "—"}
                  </p>
                </td>
                <td className="px-5 py-3.5">
                  {d.solicitante_nome || "—"}
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {d.telefone_solicitante || ""}
                  </p>
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                  {formatarDataHora(d.criado_em)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
