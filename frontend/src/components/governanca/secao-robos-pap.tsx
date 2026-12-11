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
  excluirContaPap,
  salvarContaPap,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};
const FORM_CONTA = "form-conta-pap";

const FUNCOES = [
  { valor: "CONSULTA_ESTEIRA", rotulo: "Consulta PAP (Esteira)" },
  { valor: "WHATSAPP_BOT", rotulo: "Bot WhatsApp" },
  { valor: "HISTORICO_VENDAS", rotulo: "Histórico / Auditoria PAP" },
  { valor: "BRPRONTO_GED", rotulo: "Br Pronto / GED" },
  { valor: "IMPORT_OSAB_BI", rotulo: "Importação OSAB BI" },
  { valor: "OUTROS", rotulo: "Outros" },
];

type Props = { slug: string; itens: Array<Record<string, unknown>> };

export function SecaoRobosPap({ slug, itens }: Props) {
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null);
  const [aberto, setAberto] = useState(false);
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarContaPap(a, f);
      if (r.ok) {
        setEditando(null);
        setAberto(false);
      }
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirContaPap, INICIAL);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-control-compact items-center gap-2">
        <h2 className="text-sm font-semibold">Contas de Serviço (Robôs PAP)</h2>
        <Button
          tamanho="pequeno"
          className="ml-auto"
          onClick={() => {
            setEditando(null);
            setAberto(true);
          }}
        >
          Nova conta
        </Button>
      </div>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma conta PAP cadastrada.
        </p>
      ) : (
        <AreaTabela className="max-h-[28rem] flex-none">
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Conta</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.map((c) => (
                <LinhaTabela key={String(c.id)}>
                  <Td>
                    <p className="font-medium">
                      {String(c.matricula)} · {String(c.funcao)}
                    </p>
                    {c.dominio ? (
                      <p className="text-xs text-muted-foreground">{String(c.dominio)}</p>
                    ) : null}
                  </Td>
                  <Td>
                    <BadgeStatus tom={c.ativo === false ? "neutro" : "positivo"}>
                      {c.ativo === false ? "Inativa" : "Ativa"}
                    </BadgeStatus>
                    {c.em_uso ? <span className="ml-1 text-xs text-muted-foreground">em uso</span> : null}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => {
                          setEditando(c);
                          setAberto(true);
                        }}
                      >
                        Editar
                      </Button>
                      <BotaoExcluir
                        slug={slug}
                        id={String(c.id)}
                        action={acaoExcluir}
                        pendente={pendExcluir}
                        titulo="Excluir conta"
                        aviso="A conta de serviço PAP será removida."
                      />
                    </div>
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      <Drawer
        aberto={aberto}
        onAbertoChange={setAberto}
        titulo={editando ? "Editar conta" : "Nova conta"}
        tamanho="md"
        rotuloAcao={editando ? "Atualizar" : "Criar conta"}
        formId={FORM_CONTA}
        loading={pendSalvar}
      >
        <form
          action={acaoSalvar}
          id={FORM_CONTA}
          className="grid gap-2 sm:grid-cols-2"
          key={editando ? String(editando.id) : "nova"}
        >
          <input type="hidden" name="slug" value={slug} />
          {editando ? <input type="hidden" name="id" value={String(editando.id)} /> : null}
          <select
            name="funcao"
            defaultValue={String(editando?.funcao ?? "OUTROS")}
            className="h-control-form rounded-md border border-input bg-card px-3 text-sm sm:col-span-2"
          >
            {FUNCOES.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.rotulo}
              </option>
            ))}
          </select>
          <Input
            name="matricula"
            placeholder="Matrícula PAP"
            required
            defaultValue={editando ? String(editando.matricula ?? "") : ""}
          />
          <Input
            name="senha"
            type="password"
            placeholder={editando ? "Nova senha (opcional)" : "Senha"}
            required={!editando}
          />
          <Input
            name="dominio"
            placeholder="Domínio (Br Pronto)"
            defaultValue={editando ? String(editando.dominio ?? "") : ""}
            className="sm:col-span-2"
          />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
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
