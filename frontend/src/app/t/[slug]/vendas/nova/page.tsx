import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { FormularioDeVenda } from "@/components/vendas/formulario-de-venda";
import { listarFormasDePagamento, listarPlanos, listarStatus } from "@/lib/cadastros";
import { obterCliente } from "@/lib/clientes";
import { exigirEmpresa } from "@/lib/sessao";
import { listarVendedores } from "@/lib/vendas";

export const metadata: Metadata = {
  title: "Nova venda",
};

type Parametros = PageProps<"/t/[slug]/vendas/nova">["params"];
type Busca = PageProps<"/t/[slug]/vendas/nova">["searchParams"];

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const [{ empresa }, planos, formas, status, vendedores] = await Promise.all([
    exigirEmpresa(slug),
    listarPlanos(slug),
    listarFormasDePagamento(slug),
    listarStatus(slug),
    listarVendedores(slug),
  ]);

  if (!empresa.acesso_liberado) return <AvisoDeListagem motivo="assinatura" />;

  let prefill:
    | {
        cliente_cpf_cnpj?: string;
        cliente_nome_razao_social?: string;
        cliente_email?: string;
        telefone1?: string;
        telefone2?: string;
      }
    | undefined;

  const clienteParam = Array.isArray(busca.cliente) ? busca.cliente[0] : busca.cliente;
  const clienteId = Number(clienteParam);
  if (Number.isInteger(clienteId) && clienteId > 0) {
    const cliente = await obterCliente(slug, clienteId);
    if (cliente.ok) {
      prefill = {
        cliente_cpf_cnpj: cliente.item.cpf_cnpj,
        cliente_nome_razao_social: cliente.item.nome_razao_social,
        cliente_email: cliente.item.email ?? undefined,
        telefone1: cliente.item.telefone1,
        telefone2: cliente.item.telefone2,
      };
    }
  }

  const formaParam = Array.isArray(busca.forma) ? busca.forma[0] : busca.forma;
  const formaEntradaInicial =
    (formaParam || "").toUpperCase() === "SEM_APP" ? "SEM_APP" : "APP";

  const statusItens = status.ok ? status.itens : [];
  const statusTratamento = statusItens.filter((s) =>
    (s.tipo || "").toUpperCase().includes("TRAT"),
  );
  const statusEsteira = statusItens.filter((s) =>
    (s.tipo || "").toUpperCase().includes("ESTEIRA"),
  );

  return (
    <div className="flex flex-col gap-4 pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">
            <Link href={`/t/${slug}/vendas`} className="hover:underline">
              Vendas
            </Link>
            <span aria-hidden="true"> / </span>
            Nova venda
          </p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight">Nova venda</h1>
        </div>
        <p className="text-xs text-muted-foreground">
          Status e O.S. ficam disponíveis na edição da venda.
        </p>
      </div>
      <FormularioDeVenda
        slug={slug}
        planos={planos.ok ? planos.itens : []}
        formas={formas.ok ? formas.itens : []}
        statusTratamento={statusTratamento}
        statusEsteira={statusEsteira}
        vendedores={vendedores.ok ? vendedores.itens : []}
        prefill={prefill}
        podeGestao={Boolean(empresa.acesso_liberado)}
        formaEntradaInicial={formaEntradaInicial}
      />
    </div>
  );
}

export default function PaginaNovaVenda({
  params,
  searchParams,
}: PageProps<"/t/[slug]/vendas/nova">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
