import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeConversas } from "@/components/whatsapp/lista-de-conversas";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { listarConversas } from "@/lib/whatsapp";
import { FILAS_INBOX, type FilaInbox } from "@/lib/whatsapp-modelos";

export const metadata: Metadata = {
  title: "WhatsApp",
};

const TAMANHO_PAGINA = 25;

type Parametros = PageProps<"/t/[slug]/whatsapp">["params"];
type Busca = PageProps<"/t/[slug]/whatsapp">["searchParams"];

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
  const { slug } = await params;
  const busca = await searchParams;
  const fila = filaValida(busca.fila);
  const q = Array.isArray(busca.q) ? busca.q[0] ?? "" : (busca.q ?? "");
  const pagina = paginaValida(busca.page);
  const offset = (pagina - 1) * TAMANHO_PAGINA;

  const [, lista] = await Promise.all([
    exigirEmpresa(slug),
    listarConversas(slug, { fila, q, limit: TAMANHO_PAGINA, offset }),
  ]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className={CASCA_OPERACAO}>
      <ListaDeConversas
        slug={slug}
        titulo="WhatsApp"
        itens={lista.dados.items}
        fila={fila}
        filas={lista.dados.filas}
        buscaInicial={q}
        pagina={pagina}
        tamanhoPagina={TAMANHO_PAGINA}
        temProxima={lista.dados.has_more}
      />
    </div>
  );
}

export default function PaginaWhatsapp({
  params,
  searchParams,
}: PageProps<"/t/[slug]/whatsapp">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
