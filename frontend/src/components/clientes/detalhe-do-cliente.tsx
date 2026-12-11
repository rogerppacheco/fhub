import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { Cliente } from "@/lib/clientes-modelos";

type Props = { slug: string; cliente: Cliente };

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <div className="grid gap-1 border-b border-border py-2 last:border-0 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{rotulo}</dt>
      <dd className="text-sm font-medium break-words">{valor?.trim() ? valor : "—"}</dd>
    </div>
  );
}

export function DetalheDoCliente({ slug, cliente }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            <Link href={`/t/${slug}/clientes`} className="hover:underline">
              Clientes
            </Link>
            <span aria-hidden="true"> / </span>
            {cliente.cpf_cnpj}
          </p>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-balance">
            {cliente.nome_razao_social}
          </h1>
        </div>
        <Button asChild tamanho="pequeno" variante="contorno" className="ml-auto">
          <Link href={`/t/${slug}/vendas/nova?cliente=${cliente.id}`}>Nova venda</Link>
        </Button>
      </div>

      <dl className="rounded-lg border border-border bg-card px-3">
        <Linha rotulo="CPF/CNPJ" valor={cliente.cpf_cnpj} />
        <Linha rotulo="E-mail" valor={cliente.email} />
        <Linha rotulo="Telefone 1" valor={cliente.telefone1} />
        <Linha rotulo="Telefone 2" valor={cliente.telefone2} />
        <Linha rotulo="Nome da mãe" valor={cliente.nome_mae} />
        <Linha rotulo="Nascimento" valor={cliente.data_nascimento} />
        <Linha
          rotulo="Classificação MEI"
          valor={cliente.classificacao_mei_descricao ?? cliente.classificacao_mei}
        />
        <Linha
          rotulo="Vendas"
          valor={
            cliente.vendas_count === undefined ? undefined : String(cliente.vendas_count)
          }
        />
      </dl>

      <p className="text-sm leading-6 text-muted-foreground">
        O cadastro de cliente é somente leitura nesta interface. Dados novos entram ao registrar
        uma venda.
      </p>
    </div>
  );
}
