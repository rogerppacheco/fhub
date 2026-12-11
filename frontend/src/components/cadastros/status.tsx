"use client";

import { PainelDeCadastro } from "@/components/cadastros/painel-de-cadastro";
import { Badge } from "@/components/ui/badge";
import { Campo, Select, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { excluirStatus, salvarStatus } from "@/lib/acoes-cadastros";
import {
  COR_PADRAO_DO_STATUS,
  ESTADOS_DE_STATUS,
  TIPOS_DE_STATUS,
  type StatusDeVenda,
} from "@/lib/cadastros-modelos";

type Props = { slug: string; itens: StatusDeVenda[]; podeAlterar: boolean };

const DICA_DO_ESTADO = "Separa as vendas em andamento (aberto) das encerradas (fechado).";

function nomeDoEstado(estado: string | null) {
  if (!estado) return "—";
  return (
    ESTADOS_DE_STATUS.find((item) => item.valor === estado.toUpperCase())?.rotulo ?? estado
  );
}

export function CadastroDeStatus({ slug, itens, podeAlterar }: Props) {
  return (
    <PainelDeCadastro
      slug={slug}
      itens={itens}
      podeAlterar={podeAlterar}
      rotulos={{ novo: "Novo status", editar: "Editar status", busca: "Buscar status ou tipo" }}
      vazio={
        podeAlterar
          ? "Nenhum status cadastrado. Os status marcam em que ponto cada venda está: no tratamento, na esteira de instalação, no comissionamento e na qualidade."
          : "Nenhum status disponível para o seu perfil."
      }
      // O mesmo nome pode existir em tipos diferentes.
      identificacao={(status) => `${status.nome} (${status.tipo})`}
      textoDeBusca={(status) => `${status.nome} ${status.tipo}`}
      colunas={[
        {
          titulo: "Status",
          celula: (status) => (
            <span className="flex items-center gap-2.5 font-medium">
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full border border-border"
                style={{ backgroundColor: status.cor }}
              />
              {status.nome}
            </span>
          ),
          className: "min-w-44",
        },
        { titulo: "Tipo", celula: (status) => <Badge>{status.tipo}</Badge> },
        { titulo: "Estado", celula: (status) => nomeDoEstado(status.estado) },
      ]}
      exclusao={{
        acao: excluirStatus,
        aviso:
          "As vendas que estiverem neste status ficam sem status, e automações que dependem dele deixam de funcionar. Esta ação não pode ser desfeita.",
      }}
      acaoSalvar={salvarStatus}
      campos={({ item, estado }) => {
        const estadoAtual = estado.valores?.estado ?? item?.estado ?? "";
        const estadoConhecido = ESTADOS_DE_STATUS.some((opcao) => opcao.valor === estadoAtual);
        return (
          <>
            <Campo id="status-nome" rotulo="Nome" erro={estado.erros?.nome}>
              <Input
                {...atributosDoCampo("status-nome", { erro: estado.erros?.nome })}
                name="nome"
                defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                maxLength={100}
                autoComplete="off"
                required
                autoFocus
              />
            </Campo>

            <div className="grid gap-5 sm:grid-cols-2">
              <Campo id="status-tipo" rotulo="Tipo" erro={estado.erros?.tipo}>
                <Select
                  {...atributosDoCampo("status-tipo", { erro: estado.erros?.tipo })}
                  name="tipo"
                  defaultValue={estado.valores?.tipo ?? item?.tipo ?? ""}
                  required
                >
                  <option value="" disabled>
                    Escolha…
                  </option>
                  {TIPOS_DE_STATUS.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo id="status-cor" rotulo="Cor" erro={estado.erros?.cor}>
                <input
                  {...atributosDoCampo("status-cor", { erro: estado.erros?.cor })}
                  type="color"
                  name="cor"
                  defaultValue={estado.valores?.cor ?? item?.cor ?? COR_PADRAO_DO_STATUS}
                  className="h-control-form w-full cursor-pointer rounded-md border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25"
                />
              </Campo>
            </div>

            <Campo
              id="status-estado"
              rotulo="Estado da venda"
              dica={DICA_DO_ESTADO}
              erro={estado.erros?.estado}
            >
              <Select
                {...atributosDoCampo("status-estado", {
                  dica: DICA_DO_ESTADO,
                  erro: estado.erros?.estado,
                })}
                name="estado"
                defaultValue={estadoAtual}
              >
                {ESTADOS_DE_STATUS.map((opcao) => (
                  <option key={opcao.valor} value={opcao.valor}>
                    {opcao.rotulo}
                  </option>
                ))}
                {/* Valor de um cadastro antigo: continua selecionado e não é regravado. */}
                {estadoConhecido ? null : <option value={estadoAtual}>{estadoAtual}</option>}
              </Select>
            </Campo>
          </>
        );
      }}
    />
  );
}
