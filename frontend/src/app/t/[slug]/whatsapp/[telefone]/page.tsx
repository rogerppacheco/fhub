import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeConversas } from "@/components/whatsapp/lista-de-conversas";
import { ThreadDaConversa } from "@/components/whatsapp/thread-da-conversa";
import { exigirEmpresa } from "@/lib/sessao";
import { listarConversas, obterConversa } from "@/lib/whatsapp";
import { FILAS_INBOX, type FilaInbox } from "@/lib/whatsapp-modelos";

export const metadata: Metadata = {
  title: "Conversa WhatsApp",
};

type Parametros = PageProps<"/t/[slug]/whatsapp/[telefone]">["params"];
type Busca = PageProps<"/t/[slug]/whatsapp/[telefone]">["searchParams"];

function filaValida(valor: string | string[] | undefined): FilaInbox {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return FILAS_INBOX.some((item) => item.valor === bruto)
    ? (bruto as FilaInbox)
    : "todas";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug, telefone } = await params;
  const busca = await searchParams;
  const fila = filaValida(busca.fila);
  const q = Array.isArray(busca.q) ? busca.q[0] ?? "" : (busca.q ?? "");

  const paramsVoltar = new URLSearchParams();
  if (fila !== "todas") paramsVoltar.set("fila", fila);
  if (q.trim()) paramsVoltar.set("q", q.trim());
  const query = paramsVoltar.toString();
  const voltarHref = `/t/${slug}/whatsapp${query ? `?${query}` : ""}`;

  const [, lista, detalhe] = await Promise.all([
    exigirEmpresa(slug),
    listarConversas(slug, { fila, q }),
    obterConversa(slug, telefone),
  ]);

  if (!detalhe.ok) return <AvisoDeListagem motivo={detalhe.motivo} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Atendimento da conversa selecionada.
        </p>
      </div>

      <div className="grid min-h-[32rem] gap-6 lg:grid-cols-[20rem_1fr]">
        <div className="hidden min-h-0 lg:block">
          {lista.ok ? (
            <ListaDeConversas
              slug={slug}
              itens={lista.dados.items}
              fila={fila}
              filas={lista.dados.filas}
              buscaInicial={q}
              telefoneAtivo={telefone}
            />
          ) : (
            <AvisoDeListagem motivo={lista.motivo} />
          )}
        </div>
        <ThreadDaConversa slug={slug} conversa={detalhe.conversa} voltarHref={voltarHref} />
      </div>
    </div>
  );
}

export default function PaginaDaConversaWhatsapp({
  params,
  searchParams,
}: PageProps<"/t/[slug]/whatsapp/[telefone]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
