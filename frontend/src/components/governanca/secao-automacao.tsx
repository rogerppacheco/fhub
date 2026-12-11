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
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  excluirRegraAutomacao,
  salvarRegraAutomacao,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};
const FORM_REGRA = "form-regra-automacao";
const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm";

type Props = {
  slug: string;
  regras: Array<Record<string, unknown>>;
  grupos: Array<Record<string, unknown>>;
};

export function SecaoAutomacao({ slug, regras, grupos }: Props) {
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null);
  const [aberto, setAberto] = useState(false);
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarRegraAutomacao(a, f);
      if (r.ok) {
        setEditando(null);
        setAberto(false);
      }
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirRegraAutomacao, INICIAL);

  const gruposIds = (editando?.destinos_grupos as unknown[] | undefined) ?? [];
  const numeros = (editando?.destinos_numeros as unknown[] | undefined) ?? [];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-control-compact items-center gap-2">
        <h2 className="text-sm font-semibold">Automação WhatsApp</h2>
        <Button
          tamanho="pequeno"
          className="ml-auto"
          onClick={() => {
            setEditando(null);
            setAberto(true);
          }}
        >
          Nova regra
        </Button>
      </div>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      {regras.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma regra.
        </p>
      ) : (
        <AreaTabela className="max-h-[28rem] flex-none">
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Regra</Th>
                <Th>Gatilho</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {regras.map((r) => (
                <LinhaTabela key={String(r.id)}>
                  <Td className="font-medium">{String(r.nome)}</Td>
                  <Td>{String(r.evento_gatilho)}</Td>
                  <Td>
                    <BadgeStatus tom={r.ativo === false ? "neutro" : "positivo"}>
                      {r.ativo === false ? "Inativa" : "Ativa"}
                    </BadgeStatus>
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => {
                          setEditando(r);
                          setAberto(true);
                        }}
                      >
                        Editar
                      </Button>
                      <BotaoExcluir
                        slug={slug}
                        id={String(r.id)}
                        action={acaoExcluir}
                        pendente={pendExcluir}
                        titulo="Excluir regra"
                        aviso="A regra de automação será removida."
                      />
                    </div>
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      {grupos.length > 0 ? (
        <div className="rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">Grupos disponíveis (copie o ID):</p>
          <ul className="flex flex-wrap gap-2">
            {grupos.map((g) => (
              <li key={String(g.id ?? g.jid ?? g.group_id)} className="rounded-md bg-muted px-2 py-1">
                {String(g.nome ?? g.name ?? g.subject ?? "Grupo")} ·{" "}
                {String(g.id ?? g.jid ?? g.group_id)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Drawer
        aberto={aberto}
        onAbertoChange={setAberto}
        titulo={editando ? "Editar regra" : "Nova regra"}
        tamanho="lg"
        rotuloAcao="Salvar"
        formId={FORM_REGRA}
        loading={pendSalvar}
      >
        <form
          key={editando ? String(editando.id) : "nova"}
          id={FORM_REGRA}
          action={acaoSalvar}
          className="grid gap-2"
        >
          <input type="hidden" name="slug" value={slug} />
          {editando ? <input type="hidden" name="id" value={String(editando.id)} /> : null}
          <Input name="nome" placeholder="Nome" required defaultValue={editando ? String(editando.nome ?? "") : ""} />
          <select
            name="evento_gatilho"
            defaultValue={String(editando?.evento_gatilho ?? "NOVO_CDOI")}
            className={CLASSE_SELECT}
          >
            <option value="NOVO_CDOI">Novo CDOI Solicitado</option>
          </select>
          <Input
            name="destinos_grupos"
            placeholder="IDs de grupos (separados por vírgula)"
            defaultValue={gruposIds.map(String).join(", ")}
          />
          <Input
            name="destinos_numeros"
            placeholder="Números individuais (separados por vírgula)"
            defaultValue={numeros.map(String).join(", ")}
          />
          <textarea
            name="template_mensagem"
            rows={4}
            defaultValue={
              editando
                ? String(editando.template_mensagem ?? "")
                : "🔔 *NOVO CDOI*\nCliente: {cliente}\nResp: {usuario}"
            }
            className="rounded-md border border-input bg-card px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="ativo"
              value="1"
              defaultChecked={editando ? editando.ativo !== false : true}
            />
            Ativa
          </label>
        </form>
      </Drawer>
    </div>
  );
}
