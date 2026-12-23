import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeConversas } from "@/components/whatsapp/lista-de-conversas";
import { ThreadDaConversa } from "@/components/whatsapp/thread-da-conversa";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { listarConversas, obterConversa } from "@/lib/whatsapp";
import { FILAS_INBOX, type FilaInbox } from "@/lib/whatsapp-modelos";

export const metadata: Metadata = {
  title: "Conversa WhatsApp",
};

type Parametros = PageProps<"/t/[slug]/whatsapp/[telefone]">["params"];
type Busca = PageProps<"/t/[slug]/whatsapp/[telefone]">["searchParams"];

const TAMANHO_PAGINA = 25;

function filaValida(valor: string | string[] | undefined): FilaInbox {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return FILAS_INBOX.some((item) => item.valor === bruto)
    ? (bruto as FilaInbox)
    : "todas";
}

function paginaValida(valor: string | string[] | undefined): number {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const n = Number.parseInt(bruto || "1", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug, telefone } = await params;
  const busca = await searchParams;
  const fila = filaValida(busca.fila);
  const q = Array.isArray(busca.q) ? busca.q[0] ?? "" : (busca.q ?? "");
  const pagina = paginaValida(busca.page);
  const offset = (pagina - 1) * TAMANHO_PAGINA;

  const paramsVoltar = new URLSearchParams();
  if (fila !== "todas") paramsVoltar.set("fila", fila);
  if (q.trim()) paramsVoltar.set("q", q.trim());
  if (pagina > 1) paramsVoltar.set("page", String(pagina));
  const query = paramsVoltar.toString();
  const voltarHref = `/t/${slug}/whatsapp${query ? `?${query}` : ""}`;

  const [, lista, detalhe] = await Promise.all([
    exigirEmpresa(slug),
    listarConversas(slug, { fila, q, limit: TAMANHO_PAGINA, offset }),
    obterConversa(slug, telefone),
  ]);

  if (!detalhe.ok) return <AvisoDeListagem motivo={detalhe.motivo} />;

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        WhatsApp
      </h1>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[20rem_1fr]">
        <div className="hidden min-h-0 lg:flex lg:flex-col">
          {lista.ok ? (
            <ListaDeConversas
              slug={slug}
              itens={lista.dados.items}
              fila={fila}
              filas={lista.dados.filas}
              buscaInicial={q}
              telefoneAtivo={telefone}
              pagina={pagina}
              tamanhoPagina={TAMANHO_PAGINA}
              temProxima={lista.dados.has_more}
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
