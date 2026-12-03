"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirContaPap,
  excluirDiaNaoUtil,
  excluirMotivoAusencia,
  salvarContaPap,
  salvarDiaNaoUtil,
  salvarIsencaoBoleto,
  salvarMotivoAusencia,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

const FUNCOES = [
  { valor: "CONSULTA_ESTEIRA", rotulo: "Consulta PAP (Esteira)" },
  { valor: "WHATSAPP_BOT", rotulo: "Bot WhatsApp" },
  { valor: "HISTORICO_VENDAS", rotulo: "Histórico / Auditoria PAP" },
  { valor: "BRPRONTO_GED", rotulo: "Br Pronto / GED" },
  { valor: "IMPORT_OSAB_BI", rotulo: "Importação OSAB BI" },
  { valor: "OUTROS", rotulo: "Outros" },
];

type Props = {
  slug: string;
  secao: string;
  contas: Array<Record<string, unknown>>;
  motivos: Array<Record<string, unknown>>;
  feriados: Array<Record<string, unknown>>;
  isencao: Record<string, unknown> | null;
};

export function PainelGovernanca({ slug, secao, contas, motivos, feriados, isencao }: Props) {
  if (secao === "motivos") return <SecaoMotivos slug={slug} itens={motivos} />;
  if (secao === "feriados") return <SecaoFeriados slug={slug} itens={feriados} />;
  if (secao === "isencao-boleto") return <SecaoIsencao slug={slug} config={isencao} />;
  return <SecaoPap slug={slug} itens={contas} />;
}

function SecaoPap({ slug, itens }: { slug: string; itens: Array<Record<string, unknown>> }) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarContaPap, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirContaPap, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Contas de Serviço (Robôs PAP)</h2>
      {estSalvar.erro || estExcluir.erro ? (
        <p className="text-sm text-destructive">{estSalvar.erro || estExcluir.erro}</p>
      ) : null}
      {estSalvar.ok || estExcluir.ok ? (
        <p className="text-sm text-muted-foreground">{estSalvar.detalhe || estExcluir.detalhe}</p>
      ) : null}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground">
          Nenhuma conta PAP cadastrada.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.map((c) => (
            <li key={String(c.id)} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">
                  {String(c.matricula)} · {String(c.funcao)}
                </p>
                <p className="text-muted-foreground">
                  {c.ativo === false ? "Inativa" : "Ativa"}
                  {c.em_uso ? " · em uso" : ""}
                </p>
              </div>
              <form action={acaoExcluir}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={String(c.id)} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                  Excluir
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={acaoSalvar} className="grid gap-2 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
        <h3 className="sm:col-span-2 text-sm font-semibold">Nova conta</h3>
        <input type="hidden" name="slug" value={slug} />
        <select name="funcao" defaultValue="OUTROS" className="h-11 rounded-lg border border-border bg-background px-2 text-sm">
          {FUNCOES.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.rotulo}
            </option>
          ))}
        </select>
        <Input name="matricula" placeholder="Matrícula PAP" required />
        <Input name="senha" type="password" placeholder="Senha" required />
        <Input name="dominio" placeholder="Domínio (Br Pronto)" />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="ativo" value="1" defaultChecked />
          Ativa
        </label>
        <Button type="submit" disabled={pendSalvar} className="sm:col-span-2">
          {pendSalvar ? "Salvando…" : "Criar conta"}
        </Button>
      </form>
    </div>
  );
}

function SecaoMotivos({ slug, itens }: { slug: string; itens: Array<Record<string, unknown>> }) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarMotivoAusencia, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirMotivoAusencia, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Motivos de Ausência</h2>
      {estSalvar.erro || estExcluir.erro ? (
        <p className="text-sm text-destructive">{estSalvar.erro || estExcluir.erro}</p>
      ) : null}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.map((m) => (
          <li key={String(m.id)} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
            <span>
              {String(m.motivo)}
              {m.gera_desconto ? " · gera desconto" : ""}
            </span>
            <form action={acaoExcluir}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="id" value={String(m.id)} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                Excluir
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="motivo" placeholder="Novo motivo" required className="max-w-sm" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="gera_desconto" value="1" />
          Gera desconto
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}

function SecaoFeriados({ slug, itens }: { slug: string; itens: Array<Record<string, unknown>> }) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarDiaNaoUtil, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirDiaNaoUtil, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Feriados / Dias não úteis</h2>
      {estSalvar.erro || estExcluir.erro ? (
        <p className="text-sm text-destructive">{estSalvar.erro || estExcluir.erro}</p>
      ) : null}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.map((f) => (
          <li key={String(f.id)} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
            <span>
              {String(f.data)} · {String(f.descricao)}
            </span>
            <form action={acaoExcluir}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="id" value={String(f.id)} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                Excluir
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="data" type="date" required />
        <Input name="descricao" placeholder="Descrição" className="max-w-xs" />
        <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}

function SecaoIsencao({ slug, config }: { slug: string; config: Record<string, unknown> | null }) {
  const [est, acao, pend] = useActionState(salvarIsencaoBoleto, INICIAL);
  if (!config) {
    return <p className="text-sm text-muted-foreground">Configuração de isenção indisponível.</p>;
  }
  return (
    <form action={acao} className="flex max-w-md flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold">Isenção boleto por volume</h2>
      <input type="hidden" name="slug" value={slug} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="ativo" value="1" defaultChecked={Boolean(config.ativo)} disabled={config.pode_editar === false} />
        Ativa
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Mín. vendas instaladas</span>
        <Input
          name="min_vendas_instaladas"
          type="number"
          min={1}
          defaultValue={String(config.min_vendas_instaladas ?? 30)}
          disabled={config.pode_editar === false}
        />
      </label>
      {config.pode_editar === false ? (
        <p className="text-sm text-muted-foreground">Somente Diretoria/Admin editam.</p>
      ) : (
        <Button type="submit" disabled={pend}>
          {pend ? "Salvando…" : "Salvar"}
        </Button>
      )}
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-muted-foreground">{est.detalhe}</p> : null}
    </form>
  );
}
