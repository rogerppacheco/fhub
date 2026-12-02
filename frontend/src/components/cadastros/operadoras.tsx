"use client";

import { PainelDeCadastro } from "@/components/cadastros/painel-de-cadastro";
import { Campo, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { salvarOperadora } from "@/lib/acoes-cadastros";
import type { Operadora } from "@/lib/cadastros-modelos";

type Props = { slug: string; itens: Operadora[]; podeAlterar: boolean };

export function CadastroDeOperadoras({ slug, itens, podeAlterar }: Props) {
  return (
    <PainelDeCadastro
      slug={slug}
      itens={itens}
      podeAlterar={podeAlterar}
      rotulos={{ novo: "Nova operadora", editar: "Editar operadora", busca: "Buscar operadora" }}
      vazio="Nenhuma operadora cadastrada. Comece pelas operadoras com que a empresa trabalha: os planos são criados dentro delas."
      // O CNPJ é encontrado com ou sem a pontuação.
      textoDeBusca={({ nome, cnpj }) => `${nome} ${cnpj ?? ""} ${cnpj?.replace(/\D/g, "") ?? ""}`}
      colunas={[
        {
          titulo: "Operadora",
          celula: (operadora) => <span className="font-medium">{operadora.nome}</span>,
          className: "min-w-44",
        },
        {
          titulo: "CNPJ",
          celula: (operadora) => operadora.cnpj ?? "—",
          className: "whitespace-nowrap tabular-nums",
        },
      ]}
      recursoComAtivo="operadoras"
      acaoSalvar={salvarOperadora}
      campos={({ item, estado }) => (
        <>
          <Campo id="operadora-nome" rotulo="Nome" erro={estado.erros?.nome}>
            <Input
              {...atributosDoCampo("operadora-nome", { erro: estado.erros?.nome })}
              name="nome"
              defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
              maxLength={100}
              autoComplete="off"
              required
              autoFocus
            />
          </Campo>
          <Campo id="operadora-cnpj" rotulo="CNPJ" opcional erro={estado.erros?.cnpj}>
            <Input
              {...atributosDoCampo("operadora-cnpj", { erro: estado.erros?.cnpj })}
              name="cnpj"
              defaultValue={estado.valores?.cnpj ?? item?.cnpj ?? ""}
              placeholder="00.000.000/0000-00"
              inputMode="numeric"
              maxLength={18}
              autoComplete="off"
            />
          </Campo>
        </>
      )}
    />
  );
}
