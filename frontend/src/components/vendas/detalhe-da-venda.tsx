import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  formatarDataHora,
  nomeDaFormaDePagamento,
  nomeDoPlano,
  nomeDoStatusEsteira,
  nomeDoStatusTratamento,
  type VendaResumo,
} from "@/lib/vendas-modelos";

type Props = { slug: string; venda: VendaResumo; podeEditar?: boolean };

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <div className="grid gap-1 border-b border-border py-3 last:border-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{rotulo}</dt>
      <dd className="text-sm font-medium break-words whitespace-pre-wrap">
        {valor?.trim() ? valor : "—"}
      </dd>
    </div>
  );
}

export function DetalheDaVenda({ slug, venda, podeEditar = false }: Props) {
  const endereco = [
    venda.logradouro,
    venda.numero_residencia,
    venda.complemento,
    venda.bairro,
    venda.cidade && venda.estado ? `${venda.cidade}/${venda.estado}` : venda.cidade || venda.estado,
    venda.cep,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href={`/t/${slug}/vendas`} className="hover:underline">
              Vendas
            </Link>
            <span aria-hidden="true"> / </span>
            #{venda.id}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance">
            {venda.cliente_nome_razao_social}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">{venda.cliente_cpf_cnpj}</p>
        </div>
        {podeEditar ? (
          <Button asChild variante="contorno">
            <Link href={`/t/${slug}/vendas/${venda.id}?editar=1`}>Editar</Link>
          </Button>
        ) : null}
      </div>

      <section className="rounded-2xl border border-border bg-card px-5 shadow-xs">
        <h2 className="pt-4 text-sm font-semibold">Cliente e contato</h2>
        <dl>
          <Linha rotulo="E-mail" valor={venda.cliente_email} />
          <Linha rotulo="Telefone 1" valor={venda.telefone1} />
          <Linha rotulo="Telefone 2" valor={venda.telefone2} />
          <Linha rotulo="Nome da mãe" valor={venda.nome_mae} />
          <Linha rotulo="Nascimento" valor={venda.data_nascimento} />
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-card px-5 shadow-xs">
        <h2 className="pt-4 text-sm font-semibold">Comercial</h2>
        <dl>
          <Linha rotulo="Plano" valor={nomeDoPlano(venda)} />
          <Linha rotulo="Forma de pagamento" valor={nomeDaFormaDePagamento(venda)} />
          <Linha rotulo="Status tratamento" valor={nomeDoStatusTratamento(venda)} />
          <Linha rotulo="Status esteira" valor={nomeDoStatusEsteira(venda)} />
          <Linha rotulo="Vendedor" valor={venda.vendedor_nome} />
          <Linha rotulo="OS" valor={venda.ordem_servico} />
          <Linha rotulo="Entrada" valor={venda.forma_entrada} />
          <Linha rotulo="Telefone fixo" valor={venda.tem_fixo ? "Sim" : "Não"} />
          {venda.tem_fixo ? (
            <Linha
              rotulo="Portabilidade de fixo"
              valor={
                venda.tem_portabilidade_fixo
                  ? venda.numero_fixo_portabilidade
                    ? `Sim — ${venda.numero_fixo_portabilidade}`
                    : "Sim"
                  : "Não"
              }
            />
          ) : null}
          <Linha rotulo="Criada em" valor={formatarDataHora(venda.data_criacao)} />
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-card px-5 shadow-xs">
        <h2 className="pt-4 text-sm font-semibold">Endereço e observações</h2>
        <dl>
          <Linha rotulo="Endereço" valor={endereco} />
          <Linha rotulo="Observações" valor={venda.observacoes} />
        </dl>
      </section>
    </div>
  );
}
