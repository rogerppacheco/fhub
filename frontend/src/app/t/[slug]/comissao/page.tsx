import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { obterFolhaComissao } from "@/lib/comissao";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = { title: "Comissão" };

type Parametros = PageProps<"/t/[slug]/comissao">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);

  const agora = new Date();
  const folha = await obterFolhaComissao(slug, {
    mes: agora.getMonth() + 1,
    ano: agora.getFullYear(),
  });
  if (!folha.ok) return <AvisoDeListagem motivo={folha.motivo} />;

  const linhas = folha.dados.resultados ?? folha.dados.results ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Comissão</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Folha do mês corrente desta empresa. Regras e extratos avançados seguem nas APIs migradas.
        </p>
      </div>
      {linhas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma linha na folha deste mês.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {linhas.map((linha, i) => (
            <li
              key={String(linha.vendedor_id ?? linha.username ?? i)}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="font-medium">
                {linha.vendedor_nome || linha.username || `Vendedor #${linha.vendedor_id ?? i}`}
              </span>
              <span className="text-muted-foreground">
                {linha.total_vendas != null ? `${linha.total_vendas} vendas · ` : ""}
                líquido {String(linha.valor_liquido ?? linha.valor_comissao ?? "—")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PaginaComissao({ params }: PageProps<"/t/[slug]/comissao">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}