import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Boas Vindas" };

type Parametros = PageProps<"/t/[slug]/boas-vindas">["params"];

type FilaItem = {
  id?: number;
  telefone?: string;
  venda_id?: number;
  cliente_nome?: string;
  status_boas_vindas?: string | null;
  data_envio?: string;
};

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<{ results?: FilaItem[] } | FilaItem[]>(
    "/api/crm/boas-vindas/fila-status/",
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const itens = Array.isArray(resposta.dados)
    ? resposta.dados
    : (resposta.dados.results ?? []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Boas Vindas</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Fila de envios pós-instalação e respostas dos clientes desta empresa.
        </p>
      </div>
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum envio na fila de boas-vindas.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((item, i) => (
            <li
              key={String(item.id ?? `${item.telefone}-${i}`)}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="font-medium">
                {item.cliente_nome || item.telefone || `Envio #${item.id ?? i}`}
              </span>
              <span className="text-muted-foreground">
                {item.status_boas_vindas || "Sem status"} · venda {item.venda_id ?? "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PaginaBoasVindas({ params }: PageProps<"/t/[slug]/boas-vindas">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
