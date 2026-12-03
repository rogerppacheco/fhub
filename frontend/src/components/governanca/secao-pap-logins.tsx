"use client";

import { useActionState } from "react";

import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { Button } from "@/components/ui/button";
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
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Logins PAP</h2>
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
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-3 text-sm text-muted-foreground">
        Libera todos os locks do pool PAP BO (quando sessões ficam travadas).
      </p>
      <form action={acao}>
        <input type="hidden" name="slug" value={slug} />
        <Button type="submit" disabled={pend}>
          {pend ? "Liberando…" : "Liberar logins PAP"}
        </Button>
      </form>
      <div className="mt-3">
        <MensagemEstado erro={est.erro} ok={est.ok} detalhe={est.detalhe} />
      </div>
    </div>
  );
}

function AbaHistorico({ itens }: { itens: Array<Record<string, unknown>> }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <th className="px-3 py-2">Quando</th>
            <th className="px-3 py-2">Automação</th>
            <th className="px-3 py-2">Solicitante</th>
            <th className="px-3 py-2">PAP</th>
            <th className="px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((h) => (
            <tr key={String(h.id)} className="border-b border-border last:border-0">
              <td className="px-3 py-2 whitespace-nowrap text-xs">
                {h.data_hora ? new Date(String(h.data_hora)).toLocaleString("pt-BR") : "—"}
              </td>
              <td className="px-3 py-2">{String(h.automacao ?? "—")}</td>
              <td className="px-3 py-2">{String(h.usuario_solicitante ?? h.telefone_solicitante ?? "—")}</td>
              <td className="px-3 py-2">{String(h.matricula_pap || h.login_pap_usuario || "—")}</td>
              <td className="px-3 py-2">{String(h.status_execucao_label || h.status_execucao || "—")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {itens.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Sem histórico.</p>
      ) : null}
    </div>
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
    <form action={acao} className="flex max-w-lg flex-col gap-3 rounded-2xl border border-border bg-card p-4">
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
      <Button type="submit" disabled={pend}>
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
    <div className="flex flex-col gap-3">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.map((t) => (
          <li key={String(t.id)} className="flex items-center justify-between px-4 py-2 text-sm">
            <span>
              {String(t.telefone)} · {String(t.motivo_label || t.motivo || "")}
              {t.ativo === false ? " (inativo)" : ""}
            </span>
            <form action={acaoEx}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="id" value={String(t.id)} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendEx}>
                Excluir
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <form action={acao} className="flex flex-wrap gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="telefone" placeholder="Telefone" required className="max-w-xs" />
        <Input name="descricao" placeholder="Descrição" className="max-w-xs" />
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}
