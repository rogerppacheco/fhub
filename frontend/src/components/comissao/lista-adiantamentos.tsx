import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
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
    <section className="flex min-h-0 flex-col gap-2">
      <h3 className="shrink-0 text-sm font-semibold text-muted-foreground">{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {vazio}
        </p>
      ) : (
        <AreaTabela className="max-h-72 flex-none">
          <TabelaOperacional className="min-w-[640px]">
            <CabecalhoTabela>
              <tr>
                <Th>Data</Th>
                <Th>Vendedor</Th>
                <Th className="text-right">Valor</Th>
                <Th className="text-center">Qtd vendas</Th>
                <Th>IDs vendas</Th>
                <Th>Criado por</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {linhas.map((row, i) => (
                <LinhaTabela key={String(row.id ?? i)}>
                  <Td>{dataBr(row.data)}</Td>
                  <Td>{row.vendedor_nome || "—"}</Td>
                  <Td className="text-right tabular-nums">{dinheiro(row.valor)}</Td>
                  <Td className="text-center">{row.quantidade_vendas ?? "—"}</Td>
                  <Td className="max-w-[180px] break-all text-xs text-muted-foreground">
                    {(row.venda_ids || []).join(", ") || "—"}
                  </Td>
                  <Td className="text-xs">{row.criado_por || "—"}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </section>
  );
}

export function ListaAdiantamentosEsteira({ dados }: { dados: AdiantamentosEsteira }) {
  const comissao = dados.adiantamento_comissao || [];
  const cnpj = dados.adiantamento_cnpj || [];
  const legado = dados.marcacoes_cnpj_esteira || [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-lg border border-border bg-card p-3">
      <div className="shrink-0">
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
        <section className="flex min-h-0 flex-col gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Marcações antigas (sem lançamento no mês)
          </h3>
          <AreaTabela className="max-h-72 flex-none">
            <TabelaOperacional className="min-w-[640px]">
              <CabecalhoTabela>
                <tr>
                  <Th>Data marcação</Th>
                  <Th>Vendedor</Th>
                  <Th>Cliente</Th>
                  <Th>OS</Th>
                  <Th className="text-right">Valor parâm.</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {legado.map((row, i) => (
                  <LinhaTabela key={`leg-${i}`}>
                    <Td>{dataBr(row.data_marcacao)}</Td>
                    <Td>{row.vendedor_nome || "—"}</Td>
                    <Td>{(row.cliente || "").slice(0, 48) || "—"}</Td>
                    <Td>{row.os || "—"}</Td>
                    <Td className="text-right tabular-nums">{dinheiro(row.valor_parametro_cnpj)}</Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </section>
      ) : null}
    </div>
  );
}
