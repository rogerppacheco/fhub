import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeConversas } from "@/components/whatsapp/lista-de-conversas";
import { CASCA_OPERACAO } from "@/components/ui/barra-filtros";
import { exigirEmpresa } from "@/lib/sessao";
import { listarConversas } from "@/lib/whatsapp";
import { FILAS_INBOX, type FilaInbox } from "@/lib/whatsapp-modelos";

export const metadata: Metadata = {
  title: "WhatsApp",
};

type Parametros = PageProps<"/t/[slug]/whatsapp">["params"];
type Busca = PageProps<"/t/[slug]/whatsapp">["searchParams"];

function filaValida(valor: string | string[] | undefined): FilaInbox {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return FILAS_INBOX.some((item) => item.valor === bruto)
    ? (bruto as FilaInbox)
    : "todas";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const fila = filaValida(busca.fila);
  const q = Array.isArray(busca.q) ? busca.q[0] ?? "" : (busca.q ?? "");

  const [, lista] = await Promise.all([
    exigirEmpresa(slug),
    listarConversas(slug, { fila, q }),
  ]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        WhatsApp
      </h1>
      <div className="flex min-h-0 flex-1 flex-col">
        <ListaDeConversas
          slug={slug}
          itens={lista.dados.items}
          fila={fila}
          filas={lista.dados.filas}
          buscaInicial={q}
        />
      </div>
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
