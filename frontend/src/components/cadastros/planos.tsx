"use client";

import Link from "next/link";

import { PainelDeCadastro } from "@/components/cadastros/painel-de-cadastro";
import { Campo, Select, Textarea, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { salvarPlano } from "@/lib/acoes-cadastros";
import {
  SEGMENTOS,
  decimalParaCampo,
  formatarMoeda,
  type Operadora,
  type Plano,
} from "@/lib/cadastros-modelos";

type Props = {
  slug: string;
  itens: Plano[];
  /** Operadoras da empresa, para o campo do formulário (vazio se não puderem ser lidas). */
  operadoras: Operadora[];
  podeAlterar: boolean;
};

const DICA_DO_CARTAO = "Preencha só se o preço no cartão de crédito for diferente.";

function nomeDoSegmento(segmento: string) {
  return SEGMENTOS.find((item) => item.valor === segmento)?.rotulo ?? segmento;
}

export function CadastroDePlanos({ slug, itens, operadoras, podeAlterar }: Props) {
  const ativas = operadoras.filter((operadora) => operadora.ativo);

  return (
    <PainelDeCadastro
      slug={slug}
      itens={itens}
      podeAlterar={podeAlterar}
      rotulos={{ novo: "Novo plano", editar: "Editar plano", busca: "Buscar plano ou operadora" }}
      vazio="Nenhum plano cadastrado. Os planos são o que a equipe oferece em cada venda."
      impedimentoParaCriar={
        ativas.length === 0 ? (
          <>
            Para criar planos, cadastre antes uma{" "}
            <Link
              href={`/t/${slug}/governanca?secao=cadastros_gerais&aba=operadoras`}
              className="font-medium text-foreground underline underline-offset-4"
            >
              operadora
            </Link>
            .
          </>
        ) : undefined
      }
      // Operadoras diferentes podem ter planos com o mesmo nome.
      identificacao={(plano) => `${plano.nome} (${plano.operadora_nome})`}
      textoDeBusca={(plano) => `${plano.nome} ${plano.operadora_nome}`}
      colunas={[
        {
          titulo: "Plano",
          celula: (plano) => <span className="font-medium">{plano.nome}</span>,
          className: "min-w-44",
        },
        { titulo: "Operadora", celula: (plano) => plano.operadora_nome, className: "min-w-32" },
        {
          titulo: "Segmento",
          celula: (plano) => nomeDoSegmento(plano.segmento),
          className: "whitespace-nowrap",
        },
        {
          titulo: "Valor mensal",
          celula: (plano) => formatarMoeda(plano.valor),
          className: "text-right whitespace-nowrap tabular-nums",
        },
        {
          titulo: "No cartão",
          celula: (plano) => formatarMoeda(plano.valor_cartao),
          className: "text-right whitespace-nowrap tabular-nums",
        },
      ]}
      recursoComAtivo="planos"
      acaoSalvar={salvarPlano}
      campos={({ item, estado }) => {
        const operadoraAtual = estado.valores?.operadora ?? (item ? String(item.operadora) : "");
        // A operadora do plano continua na lista mesmo inativa: editar o plano não a troca.
        const opcoes = operadoras.filter(
          (operadora) => operadora.ativo || String(operadora.id) === operadoraAtual,
        );
        return (
          <>
            <Campo id="plano-nome" rotulo="Nome" erro={estado.erros?.nome}>
              <Input
                {...atributosDoCampo("plano-nome", { erro: estado.erros?.nome })}
                name="nome"
                defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                maxLength={100}
                autoComplete="off"
                required
                autoFocus
              />
            </Campo>

            <div className="grid gap-5 sm:grid-cols-2">
              <Campo id="plano-operadora" rotulo="Operadora" erro={estado.erros?.operadora}>
                <Select
                  {...atributosDoCampo("plano-operadora", { erro: estado.erros?.operadora })}
                  name="operadora"
                  defaultValue={operadoraAtual}
                  required
                >
                  <option value="" disabled>
                    Escolha…
                  </option>
                  {opcoes.map((operadora) => (
                    <option key={operadora.id} value={operadora.id}>
                      {operadora.nome}
                      {operadora.ativo ? "" : " (inativa)"}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo id="plano-segmento" rotulo="Segmento" erro={estado.erros?.segmento}>
                <Select
                  {...atributosDoCampo("plano-segmento", { erro: estado.erros?.segmento })}
                  name="segmento"
                  defaultValue={estado.valores?.segmento ?? item?.segmento ?? SEGMENTOS[0].valor}
                >
                  {SEGMENTOS.map((segmento) => (
                    <option key={segmento.valor} value={segmento.valor}>
                      {segmento.rotulo}
                    </option>
                  ))}
                </Select>
              </Campo>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Campo id="plano-valor" rotulo="Valor mensal (R$)" erro={estado.erros?.valor}>
                <Input
                  {...atributosDoCampo("plano-valor", { erro: estado.erros?.valor })}
                  name="valor"
                  defaultValue={estado.valores?.valor ?? decimalParaCampo(item?.valor ?? null)}
                  placeholder="99,90"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                />
              </Campo>
              <Campo
                id="plano-valor-cartao"
                rotulo="Valor no cartão (R$)"
                opcional
                dica={DICA_DO_CARTAO}
                erro={estado.erros?.valor_cartao}
              >
                <Input
                  {...atributosDoCampo("plano-valor-cartao", {
                    dica: DICA_DO_CARTAO,
                    erro: estado.erros?.valor_cartao,
                  })}
                  name="valor_cartao"
                  defaultValue={
                    estado.valores?.valor_cartao ?? decimalParaCampo(item?.valor_cartao ?? null)
                  }
                  placeholder="89,90"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </Campo>
            </div>

            <Campo id="plano-beneficios" rotulo="Benefícios" opcional erro={estado.erros?.beneficios}>
              <Textarea
                {...atributosDoCampo("plano-beneficios", { erro: estado.erros?.beneficios })}
                name="beneficios"
                defaultValue={estado.valores?.beneficios ?? item?.beneficios ?? ""}
                placeholder="O que o plano inclui"
              />
            </Campo>
          </>
        );
      }}
    />
  );
}
