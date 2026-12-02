import type { HistoricoPagamento } from "@/lib/comissao-modelos";

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ListaHistoricoPagamentos({ itens }: { itens: HistoricoPagamento[] }) {
  if (itens.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum histórico de pagamento para o período.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>
            <th className="px-4 py-3 font-medium">Mês/Ano</th>
            <th className="px-4 py-3 text-right font-medium">Total pago (equipe)</th>
            <th className="px-4 py-3 text-right font-medium">Total recebido (ciclo)</th>
            <th className="px-4 py-3 text-right font-medium">Diferença</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((row, i) => (
            <tr key={`${row.ano_mes}-${i}`} className="border-t border-border">
              <td className="px-4 py-3 font-medium">{row.ano_mes || "—"}</td>
              <td className="px-4 py-3 text-right">{dinheiro(row.total_pago_equipe)}</td>
              <td className="px-4 py-3 text-right">{dinheiro(row.total_recebido_ciclo)}</td>
              <td className="px-4 py-3 text-right">{dinheiro(row.diferenca_pago_recebido)}</td>
              <td className="px-4 py-3">
                <span
                  className={
                    String(row.status || "").toLowerCase() === "fechado"
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-muted-foreground"
                  }
                >
                  {row.status || "—"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
