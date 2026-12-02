import type { AdiantamentosEsteira, LinhaAdiantamento } from "@/lib/comissao-modelos";

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dataBr(iso?: string) {
  if (!iso) return "—";
  const parte = iso.slice(0, 10);
  const [a, m, d] = parte.split("-");
  if (a && m && d) return `${d}/${m}/${a}`;
  try {
    return new Date(iso).toLocaleString("pt-BR");
  } catch {
    return iso;
  }
}

function TabelaLancamentos({
  titulo,
  vazio,
  linhas,
}: {
  titulo: string;
  vazio: string;
  linhas: LinhaAdiantamento[];
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-muted-foreground">{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {vazio}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Vendedor</th>
                <th className="px-3 py-2 text-right font-medium">Valor</th>
                <th className="px-3 py-2 text-center font-medium">Qtd vendas</th>
                <th className="px-3 py-2 font-medium">IDs vendas</th>
                <th className="px-3 py-2 font-medium">Criado por</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((row, i) => (
                <tr key={String(row.id ?? i)} className="border-t border-border">
                  <td className="px-3 py-2">{dataBr(row.data)}</td>
                  <td className="px-3 py-2">{row.vendedor_nome || "—"}</td>
                  <td className="px-3 py-2 text-right">{dinheiro(row.valor)}</td>
                  <td className="px-3 py-2 text-center">{row.quantidade_vendas ?? "—"}</td>
                  <td className="max-w-[180px] break-all px-3 py-2 text-xs text-muted-foreground">
                    {(row.venda_ids || []).join(", ") || "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">{row.criado_por || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ListaAdiantamentosEsteira({ dados }: { dados: AdiantamentosEsteira }) {
  const comissao = dados.adiantamento_comissao || [];
  const cnpj = dados.adiantamento_cnpj || [];
  const legado = dados.marcacoes_cnpj_esteira || [];

  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div>
        <h2 className="font-semibold tracking-tight">O que foi lançado na esteira (Instaladas)</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Inclui adiantamento de comissão e marcações de adiantamento CNPJ feitas na esteira.
        </p>
      </div>

      <TabelaLancamentos
        titulo="Adiantamento de comissão"
        vazio="Nenhum lançamento de adiantamento de comissão da esteira neste mês."
        linhas={comissao}
      />

      <TabelaLancamentos
        titulo="Adiantamento CNPJ"
        vazio="Nenhum lançamento financeiro de adiantamento CNPJ da esteira neste mês."
        linhas={cnpj}
      />

      {legado.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Marcações antigas (sem lançamento no mês)
          </h3>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Data marcação</th>
                  <th className="px-3 py-2 font-medium">Vendedor</th>
                  <th className="px-3 py-2 font-medium">Cliente</th>
                  <th className="px-3 py-2 font-medium">OS</th>
                  <th className="px-3 py-2 text-right font-medium">Valor parâm.</th>
                </tr>
              </thead>
              <tbody>
                {legado.map((row, i) => (
                  <tr key={`leg-${i}`} className="border-t border-border">
                    <td className="px-3 py-2">{dataBr(row.data_marcacao)}</td>
                    <td className="px-3 py-2">{row.vendedor_nome || "—"}</td>
                    <td className="px-3 py-2">{(row.cliente || "").slice(0, 48) || "—"}</td>
                    <td className="px-3 py-2">{row.os || "—"}</td>
                    <td className="px-3 py-2 text-right">{dinheiro(row.valor_parametro_cnpj)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
