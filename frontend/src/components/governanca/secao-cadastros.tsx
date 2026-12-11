"use client";

import { CadastroDeFormasDePagamento } from "@/components/cadastros/formas-de-pagamento";
import { CadastroDeOperadoras } from "@/components/cadastros/operadoras";
import { CadastroDePlanos } from "@/components/cadastros/planos";
import { CadastroDeStatus } from "@/components/cadastros/status";
import { PainelDeCadastro } from "@/components/cadastros/painel-de-cadastro";
import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { Campo, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import {
  excluirEtapaErroAjudaGc,
  excluirMotivoPendencia,
  excluirStatusAgendamento,
  salvarEtapaErroAjudaGc,
  salvarMotivoPendencia,
  salvarStatusAgendamento,
} from "@/lib/acoes-cadastros";
import {
  CONTEXTOS_ETAPA_ERRO,
  COR_PADRAO_DO_STATUS,
  type EtapaErroAjudaGc,
  type FormaDePagamento,
  type MotivoPendencia,
  type Operadora,
  type Plano,
  type StatusAgendamento,
  type StatusDeVenda,
} from "@/lib/cadastros-modelos";

const ABAS = [
  { valor: "operadoras", rotulo: "Operadoras" },
  { valor: "planos", rotulo: "Planos" },
  { valor: "formas-pagamento", rotulo: "Formas de pagamento" },
  { valor: "status", rotulo: "Status" },
  { valor: "status-agendamento", rotulo: "Status agendamento" },
  { valor: "motivos-pendencia", rotulo: "Motivos pendência" },
  { valor: "etapas-erro-ajuda-gc", rotulo: "Etapas erro Ajuda GC" },
];

type Props = {
  slug: string;
  aba: string;
  podeAlterar: boolean;
  operadoras: Operadora[];
  planos: Plano[];
  formas: FormaDePagamento[];
  status: StatusDeVenda[];
  statusAgendamento: StatusAgendamento[];
  motivosPendencia: MotivoPendencia[];
  etapasErro: EtapaErroAjudaGc[];
};

export function SecaoCadastrosGerais(props: Props) {
  const aba = ABAS.some((a) => a.valor === props.aba) ? props.aba : "operadoras";
  const { slug, podeAlterar } = props;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <h2 className="text-sm font-semibold">Cadastros Gerais</h2>
      <SubtabsGovernanca slug={slug} secao="cadastros_gerais" abas={ABAS} aba={aba} />

      {aba === "operadoras" ? (
        <CadastroDeOperadoras slug={slug} itens={props.operadoras} podeAlterar={podeAlterar} />
      ) : null}
      {aba === "planos" ? (
        <CadastroDePlanos
          slug={slug}
          itens={props.planos}
          operadoras={props.operadoras.filter((o) => o.ativo)}
          podeAlterar={podeAlterar}
        />
      ) : null}
      {aba === "formas-pagamento" ? (
        <CadastroDeFormasDePagamento slug={slug} itens={props.formas} podeAlterar={podeAlterar} />
      ) : null}
      {aba === "status" ? (
        <CadastroDeStatus slug={slug} itens={props.status} podeAlterar={podeAlterar} />
      ) : null}
      {aba === "status-agendamento" ? (
        <PainelDeCadastro
          slug={slug}
          itens={props.statusAgendamento}
          podeAlterar={podeAlterar}
          rotulos={{
            novo: "Novo status de agendamento",
            editar: "Editar status de agendamento",
            busca: "Buscar",
          }}
          vazio="Nenhum status de agendamento."
          textoDeBusca={(i) => i.nome}
          colunas={[
            { titulo: "Nome", celula: (i) => <span className="font-medium">{i.nome}</span> },
            { titulo: "Ordem", celula: (i) => i.ordem },
            {
              titulo: "Cor",
              celula: (i) => (
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-full border" style={{ background: i.cor }} />
                  {i.cor}
                </span>
              ),
            },
          ]}
          exclusao={{
            acao: excluirStatusAgendamento,
            aviso: "Excluir este status de agendamento?",
          }}
          acaoSalvar={salvarStatusAgendamento}
          campos={({ item, estado }) => (
            <>
              <Campo id="sa-nome" rotulo="Nome" erro={estado.erros?.nome}>
                <Input
                  {...atributosDoCampo("sa-nome", { erro: estado.erros?.nome })}
                  name="nome"
                  defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                  required
                />
              </Campo>
              <Campo id="sa-ordem" rotulo="Ordem" opcional>
                <Input
                  name="ordem"
                  type="number"
                  defaultValue={estado.valores?.ordem ?? String(item?.ordem ?? 0)}
                />
              </Campo>
              <Campo id="sa-cor" rotulo="Cor" opcional>
                <Input
                  name="cor"
                  type="color"
                  defaultValue={estado.valores?.cor ?? item?.cor ?? COR_PADRAO_DO_STATUS}
                />
              </Campo>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="ativo"
                  value="1"
                  defaultChecked={item ? item.ativo : true}
                />
                Ativo
              </label>
            </>
          )}
        />
      ) : null}
      {aba === "motivos-pendencia" ? (
        <PainelDeCadastro
          slug={slug}
          itens={props.motivosPendencia}
          podeAlterar={podeAlterar}
          rotulos={{ novo: "Novo motivo", editar: "Editar motivo", busca: "Buscar" }}
          vazio="Nenhum motivo de pendência."
          textoDeBusca={(i) => `${i.nome} ${i.tipo_pendencia ?? ""}`}
          colunas={[
            { titulo: "Motivo", celula: (i) => <span className="font-medium">{i.nome}</span> },
            { titulo: "Tipo", celula: (i) => i.tipo_pendencia ?? "—" },
          ]}
          exclusao={{
            acao: excluirMotivoPendencia,
            aviso: "Excluir este motivo de pendência?",
          }}
          acaoSalvar={salvarMotivoPendencia}
          campos={({ item, estado }) => (
            <>
              <Campo id="mp-nome" rotulo="Motivo" erro={estado.erros?.nome}>
                <Input
                  name="nome"
                  defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                  required
                />
              </Campo>
              <Campo id="mp-tipo" rotulo="Tipo" opcional>
                <Input
                  name="tipo_pendencia"
                  defaultValue={estado.valores?.tipo_pendencia ?? item?.tipo_pendencia ?? ""}
                  placeholder="Ex: Documentação"
                />
              </Campo>
            </>
          )}
        />
      ) : null}
      {aba === "etapas-erro-ajuda-gc" ? (
        <PainelDeCadastro
          slug={slug}
          itens={props.etapasErro}
          podeAlterar={podeAlterar}
          rotulos={{ novo: "Nova etapa", editar: "Editar etapa", busca: "Buscar" }}
          vazio="Nenhuma etapa cadastrada."
          textoDeBusca={(i) => `${i.nome} ${i.contexto}`}
          identificacao={(i) => `${i.nome} (${i.contexto})`}
          colunas={[
            { titulo: "Etapa", celula: (i) => <span className="font-medium">{i.nome}</span> },
            {
              titulo: "Contexto",
              celula: (i) =>
                CONTEXTOS_ETAPA_ERRO.find((c) => c.valor === i.contexto)?.rotulo ?? i.contexto,
            },
            { titulo: "Ordem", celula: (i) => i.ordem },
          ]}
          exclusao={{
            acao: excluirEtapaErroAjudaGc,
            aviso: "Excluir esta etapa?",
          }}
          acaoSalvar={salvarEtapaErroAjudaGc}
          campos={({ item, estado }) => (
            <>
              <Campo id="ee-nome" rotulo="Nome" erro={estado.erros?.nome}>
                <Input
                  name="nome"
                  defaultValue={estado.valores?.nome ?? item?.nome ?? ""}
                  required
                />
              </Campo>
              <Campo id="ee-ctx" rotulo="Contexto" erro={estado.erros?.contexto}>
                <select
                  name="contexto"
                  defaultValue={estado.valores?.contexto ?? item?.contexto ?? "auditoria"}
                  className="h-control-form w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  {CONTEXTOS_ETAPA_ERRO.map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="ee-ordem" rotulo="Ordem" opcional>
                <Input
                  name="ordem"
                  type="number"
                  defaultValue={estado.valores?.ordem ?? String(item?.ordem ?? 0)}
                />
              </Campo>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="ativo"
                  value="1"
                  defaultChecked={item ? item.ativo : true}
                />
                Ativa
              </label>
            </>
          )}
        />
      ) : null}
    </div>
  );
}
