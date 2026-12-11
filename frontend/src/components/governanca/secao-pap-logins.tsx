"use client";

import { useActionState, useState } from "react";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BotaoExcluir } from "@/components/governanca/botao-excluir";
import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  excluirTelefoneSemIa,
  liberarPapBo,
  salvarTelefoneSemIa,
  salvarWhatsappIaConfig,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

const ABAS = [
  { valor: "liberar", rotulo: "Liberar pool" },
  { valor: "historico", rotulo: "Histórico" },
  { valor: "ia", rotulo: "IA WhatsApp" },
  { valor: "telefones", rotulo: "Telefones sem IA" },
];

type Props = {
  slug: string;
  aba: string;
  historico: Array<Record<string, unknown>>;
  iaConfig: Record<string, unknown> | null;
  telefones: Array<Record<string, unknown>>;
};

export function SecaoPapLogins({ slug, aba, historico, iaConfig, telefones }: Props) {
  const ativa = ABAS.some((a) => a.valor === aba) ? aba : "liberar";
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Logins PAP</h2>
      <SubtabsGovernanca slug={slug} secao="pap-logins" abas={ABAS} aba={ativa} />
      {ativa === "liberar" ? <AbaLiberar slug={slug} /> : null}
      {ativa === "historico" ? <AbaHistorico itens={historico} /> : null}
      {ativa === "ia" ? <AbaIa slug={slug} config={iaConfig} /> : null}
      {ativa === "telefones" ? <AbaTelefones slug={slug} itens={telefones} /> : null}
    </div>
  );
}

function AbaLiberar({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(liberarPapBo, INICIAL);
  const [aberto, setAberto] = useState(false);
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="mb-2 text-sm text-muted-foreground">
        Libera todos os locks do pool PAP BO (quando sessões ficam travadas).
      </p>
      <form id="form-liberar-pap" action={acao}>
        <input type="hidden" name="slug" value={slug} />
      </form>
      <Button type="button" tamanho="pequeno" disabled={pend} onClick={() => setAberto(true)}>
        {pend ? "Liberando…" : "Liberar logins PAP"}
      </Button>
      <div className="mt-2">
        <MensagemEstado erro={est.erro} ok={est.ok} detalhe={est.detalhe} />
      </div>
      <ModalPadrao
        aberto={aberto}
        onAbertoChange={(proximo) => {
          if (!proximo && !pend) setAberto(false);
        }}
        titulo="Liberar logins PAP"
        rotuloAcao="Liberar"
        loading={pend}
        formId="form-liberar-pap"
      >
        <p className="text-sm leading-6 text-muted-foreground">
          Todos os locks do pool PAP BO desta empresa serão liberados.
        </p>
      </ModalPadrao>
    </div>
  );
}

function AbaHistorico({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (itens.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem histórico.
      </p>
    );
  }
  return (
    <AreaTabela className="max-h-[32rem] flex-none">
      <TabelaOperacional>
        <CabecalhoTabela>
          <tr>
            <Th>Quando</Th>
            <Th>Automação</Th>
            <Th>Solicitante</Th>
            <Th>PAP</Th>
            <Th>Status</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.map((h) => (
            <LinhaTabela key={String(h.id)}>
              <Td className="whitespace-nowrap text-xs">
                {h.data_hora ? new Date(String(h.data_hora)).toLocaleString("pt-BR") : "—"}
              </Td>
              <Td>{String(h.automacao ?? "—")}</Td>
              <Td>{String(h.usuario_solicitante ?? h.telefone_solicitante ?? "—")}</Td>
              <Td>{String(h.matricula_pap || h.login_pap_usuario || "—")}</Td>
              <Td>
                <BadgeStatus>{String(h.status_execucao_label || h.status_execucao || "—")}</BadgeStatus>
              </Td>
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

const TOGGLES_IA = [
  { chave: "ia_contatos_externos_ativa", rotulo: "IA para contatos externos" },
  { chave: "ia_clientes_venda_ativa", rotulo: "IA para clientes de venda" },
  { chave: "ia_vendedores_duvidas_ativa", rotulo: "IA para dúvidas de vendedores" },
  { chave: "ia_boas_vindas_sugestao_ativa", rotulo: "Sugestão de boas-vindas" },
] as const;

function AbaIa({ slug, config }: { slug: string; config: Record<string, unknown> | null }) {
  const [est, acao, pend] = useActionState(salvarWhatsappIaConfig, INICIAL);
  if (!config) {
    return <p className="text-sm text-muted-foreground">Configuração de IA indisponível.</p>;
  }
  return (
    <form action={acao} className="flex max-w-lg flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      {TOGGLES_IA.map(({ chave, rotulo }) => (
        <label key={chave} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={chave}
            value="1"
            defaultChecked={Boolean(config[chave])}
          />
          {rotulo}
        </label>
      ))}
      <Button type="submit" tamanho="pequeno" disabled={pend} className="w-fit">
        {pend ? "Salvando…" : "Salvar IA"}
      </Button>
      <MensagemEstado erro={est.erro} ok={est.ok} detalhe={est.detalhe} />
    </form>
  );
}

function AbaTelefones({ slug, itens }: { slug: string; itens: Array<Record<string, unknown>> }) {
  const [est, acao, pend] = useActionState(salvarTelefoneSemIa, INICIAL);
  const [estEx, acaoEx, pendEx] = useActionState(excluirTelefoneSemIa, INICIAL);
  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <form action={acao} className="flex flex-wrap gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="telefone" placeholder="Telefone" required className="max-w-xs" />
        <Input name="descricao" placeholder="Descrição" className="max-w-xs" />
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          Adicionar
        </Button>
      </form>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Telefone</Th>
              <Th>Motivo</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((t) => (
              <LinhaTabela key={String(t.id)}>
                <Td className="font-medium">{String(t.telefone)}</Td>
                <Td>
                  {String(t.motivo_label || t.motivo || "")}
                  {t.ativo === false ? " (inativo)" : ""}
                </Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(t.id)}
                      action={acaoEx}
                      pendente={pendEx}
                      titulo="Excluir telefone"
                      aviso="O telefone sai da lista sem IA."
                    />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}
