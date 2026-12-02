"use client";

import { PainelDeCadastro } from "@/components/cadastros/painel-de-cadastro";
import { Badge } from "@/components/ui/badge";
import { Campo, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { salvarFormaDePagamento } from "@/lib/acoes-cadastros";
import type { FormaDePagamento } from "@/lib/cadastros-modelos";

type Props = { slug: string; itens: FormaDePagamento[]; podeAlterar: boolean };

export function CadastroDeFormasDePagamento({ slug, itens, podeAlterar }: Props) {
  return (
    <PainelDeCadastro
      slug={slug}
      itens={itens}
      podeAlterar={podeAlterar}
      rotulos={{
        novo: "Nova forma de pagamento",
        editar: "Editar forma de pagamento",
        busca: "Buscar forma de pagamento",
      }}
      vazio="Nenhuma forma de pagamento cadastrada. Elas aparecem para a equipe escolher ao registrar uma venda."
      textoDeBusca={(forma) => forma.nome}
      colunas={[
        {
          titulo: "Forma de pagamento",
          celula: (forma) => <span className="font-medium">{forma.nome}</span>,
          className: "min-w-44",
        },
        {
          titulo: "Desconto",
          celula: (forma) => (forma.aplica_desconto ? <Badge tom="marca">Com desconto</Badge> : "—"),
        },
      ]}
      recursoComAtivo="formas-pagamento"
      acaoSalvar={salvarFormaDePagamento}
      campos={({ item, estado }) => {
        const comDesconto = estado.valores
          ? estado.valores.aplica_desconto === "on"
          : (item?.aplica_desconto ?? false);
        return (
          <>
            <Campo id="forma-nome" rotulo="Nome" erro={estado.erros?.nome}>
              <Input
                {...atributosDoCampo("forma-nome", { erro: estado.erros?.nome })}
                name="nome"
                defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                placeholder="Boleto, cartão de crédito, débito em conta…"
                maxLength={100}
                autoComplete="off"
                required
                autoFocus
              />
            </Campo>
            <label className="flex items-start gap-3 rounded-lg border border-border px-3.5 py-3 text-sm select-none">
              <input
                type="checkbox"
                name="aplica_desconto"
                defaultChecked={comDesconto}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="font-medium">Tem desconto</span>
                <span className="mt-0.5 block leading-5 text-muted-foreground">
                  Marque quando pagar por esta forma dá desconto no valor do plano.
                </span>
              </span>
            </label>
          </>
        );
      }}
    />
  );
}
