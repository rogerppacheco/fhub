"use client";

import { useActionState, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enviarPedidoAjudaGc } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Contexto = {
  etapas?: Array<{ nome: string }>;
  login_bo?: string;
  login_vendedor?: string;
  cpf_cnpj_cliente?: string;
  numero_pedido?: string;
  contato?: string;
  nome_gc?: string;
  email_gc?: string;
};

type Props = {
  slug: string;
  vendaId: number;
  aberto: boolean;
  onFechar: () => void;
};

export function ModalPedidoAjudaGc({ slug, vendaId, aberto, onFechar }: Props) {
  const [estado, acao, pendente] = useActionState(enviarPedidoAjudaGc, ACAO_INICIAL);
  const [contexto, setContexto] = useState<Contexto | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erroCtx, setErroCtx] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    let cancelado = false;
    setCarregando(true);
    setErroCtx(null);
    fetch(`/t/${slug}/auditoria/contexto-ajuda-gc?venda_id=${vendaId}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!r.ok) throw new Error(dados.detail || "Falha ao carregar contexto.");
        if (!cancelado) setContexto(dados);
      })
      .catch((e: Error) => {
        if (!cancelado) setErroCtx(e.message);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [aberto, slug, vendaId]);

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-ajuda-gc"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 id="titulo-ajuda-gc" className="text-base font-semibold">
          Pedido de ajuda GC (abrir chamado TI)
        </h2>
        {contexto?.nome_gc || contexto?.email_gc ? (
          <p className="mt-1 text-sm text-muted-foreground">
            GC: {contexto.nome_gc || "—"} · {contexto.email_gc || "—"}
          </p>
        ) : null}

        {carregando ? (
          <p className="mt-4 text-sm text-muted-foreground">Carregando contexto…</p>
        ) : null}
        {erroCtx ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {erroCtx}
          </p>
        ) : null}

        {!carregando && !erroCtx ? (
          <form action={acao} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={vendaId} />
            <input type="hidden" name="origem" value="auditoria" />
            <input type="hidden" name="tipo" value="abrir_chamado_ti" />

            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Login BO</span>
              <Input name="login_bo" defaultValue={contexto?.login_bo || ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Login vendedor</span>
              <Input name="login_vendedor" defaultValue={contexto?.login_vendedor || ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">CPF/CNPJ</span>
              <Input name="cpf_cnpj_cliente" defaultValue={contexto?.cpf_cnpj_cliente || ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Nº pedido</span>
              <Input name="numero_pedido" defaultValue={contexto?.numero_pedido || ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Contato</span>
              <Input name="contato" defaultValue={contexto?.contato || ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Etapa do erro</span>
              <select
                name="etapa_erro"
                className="h-10 rounded-lg border border-border bg-background px-3"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Selecione…
                </option>
                {(contexto?.etapas || []).map((e) => (
                  <option key={e.nome} value={e.nome}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Detalhe do cenário</span>
              <textarea
                name="detalhe_cenario"
                rows={3}
                required
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Nº registro</span>
              <Input name="numero_registro" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Evidência (opcional)</span>
              <Input type="file" name="evidencia" accept="image/*,.pdf" />
            </label>

            {estado.erro ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {estado.erro}
              </p>
            ) : null}
            {estado.ok ? (
              <p role="status" className="text-sm text-muted-foreground sm:col-span-2">
                {estado.detalhe}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
              <Button type="button" variante="contorno" onClick={onFechar}>
                Fechar
              </Button>
              <Button type="submit" disabled={pendente}>
                {pendente ? "Enviando…" : "Enviar ao GC"}
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
