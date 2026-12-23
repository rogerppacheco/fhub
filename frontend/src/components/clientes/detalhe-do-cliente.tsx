"use client";

import { ArrowLeft, Copy, MessageCircle, Plus } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  formatarCpfCnpj,
  formatarTelefone,
  telefoneParaWhatsapp,
  type Cliente,
} from "@/lib/clientes-modelos";
import { formatarDataBr } from "@/lib/datas";

type Props = { slug: string; cliente: Cliente };

async function copiar(rotulo: string, valor: string) {
  try {
    await navigator.clipboard.writeText(valor);
    toast.success(`${rotulo} copiado.`);
  } catch {
    toast.error(`Não foi possível copiar o ${rotulo.toLowerCase()}.`);
  }
}

function Linha({
  rotulo,
  valor,
  copiavel,
  mono,
}: {
  rotulo: string;
  valor: string | null | undefined;
  copiavel?: boolean;
  mono?: boolean;
}) {
  const limpo = valor?.trim();
  const vazio = !limpo || limpo === "—";

  return (
    <div className="grid items-center gap-1 border-b border-border py-2 last:border-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-xs font-medium text-muted-foreground sm:text-sm">{rotulo}</dt>
      <dd className="flex items-center gap-2 text-sm font-medium break-words">
        <span className={mono ? "font-mono tabular-nums" : undefined}>
          {vazio ? "—" : limpo}
        </span>
        {copiavel && !vazio ? (
          <button
            type="button"
            title={`Copiar ${rotulo}`}
            aria-label={`Copiar ${rotulo}`}
            onClick={() => copiar(rotulo, limpo!)}
            className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Copy className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </dd>
    </div>
  );
}

export function DetalheDoCliente({ slug, cliente }: Props) {
  const docFormatado = formatarCpfCnpj(cliente.cpf_cnpj);
  const tel1Formatado = cliente.telefone1 ? formatarTelefone(cliente.telefone1) : undefined;
  const tel2Formatado = cliente.telefone2 ? formatarTelefone(cliente.telefone2) : undefined;
  const wpp = telefoneParaWhatsapp(cliente.telefone1 || cliente.telefone2);

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link
              href={`/t/${slug}/clientes`}
              className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            >
              <ArrowLeft className="size-3" aria-hidden="true" />
              Clientes
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-mono tabular-nums">{docFormatado}</span>
          </p>
          <h1 className="mt-0.5 truncate text-base font-semibold tracking-tight sm:text-lg">
            {cliente.nome_razao_social}
          </h1>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {wpp ? (
            <Button asChild tamanho="pequeno" variante="contorno">
              <Link href={`/t/${slug}/whatsapp/${wpp}`}>
                <MessageCircle className="size-3.5" aria-hidden="true" />
                WhatsApp
              </Link>
            </Button>
          ) : null}
          <Button asChild tamanho="pequeno">
            <Link href={`/t/${slug}/vendas/nova?cliente=${cliente.id}`}>
              <Plus className="size-3.5" aria-hidden="true" />
              Nova venda
            </Link>
          </Button>
        </div>
      </header>

      <dl className="rounded-lg border border-border bg-card px-4 py-1">
        <Linha rotulo="CPF/CNPJ" valor={docFormatado} copiavel mono />
        <Linha rotulo="E-mail" valor={cliente.email} copiavel />
        <Linha rotulo="Telefone 1" valor={tel1Formatado} copiavel mono />
        <Linha rotulo="Telefone 2" valor={tel2Formatado} copiavel mono />
        <Linha rotulo="Nome da mãe" valor={cliente.nome_mae} />
        <Linha rotulo="Nascimento" valor={formatarDataBr(cliente.data_nascimento)} mono />
        <Linha
          rotulo="Classificação MEI"
          valor={cliente.classificacao_mei_descricao ?? cliente.classificacao_mei}
        />
        <Linha
          rotulo="Vendas registradas"
          valor={
            cliente.vendas_count === undefined ? undefined : String(cliente.vendas_count)
          }
          mono
        />
      </dl>

      <p className="text-xs leading-5 text-muted-foreground">
        O cadastro de cliente é somente leitura nesta interface. Novos dados entram automaticamente
        ao registrar uma venda.
      </p>
    </div>
  );
}
