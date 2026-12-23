"use client";

import { LoaderCircle, UserCheck, UserRoundX, XCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/campo";
import {
  assumirConversa,
  encerrarConversa,
  enviarTextoWhatsapp,
  liberarConversa,
} from "@/lib/acoes-whatsapp";
import { cn } from "@/lib/utils";
import {
  ENVIO_INICIAL,
  formatarQuando,
  rotuloDoStatus,
  type ConversaDetalhe,
  type EstadoDoEnvio,
} from "@/lib/whatsapp-modelos";

type Props = {
  slug: string;
  conversa: ConversaDetalhe;
  voltarHref: string;
};

export function ThreadDaConversa({ slug, conversa, voltarHref }: Props) {
  const fimRef = useRef<HTMLDivElement>(null);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [pendente, iniciarAcao] = useTransition();

  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoEnvio, formulario: FormData) => {
      const resultado = await enviarTextoWhatsapp(anterior, formulario);
      if (resultado.ok) toast.success("Mensagem enviada.");
      else if (resultado.erro) toast.error(resultado.erro);
      return resultado;
    },
    ENVIO_INICIAL,
  );

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "end" });
  }, [conversa.mensagens.length, estado.ok]);

  const nome = conversa.cliente?.trim() || conversa.telefone_exibicao;
  const podeTexto = Boolean(conversa.pode_texto_livre);

  function executar(
    acaoRemota: () => Promise<{ erro?: string; ok?: boolean }>,
    mensagemOk: string,
  ) {
    setErroAcao(null);
    iniciarAcao(async () => {
      const resultado = await acaoRemota();
      if (resultado.erro) {
        setErroAcao(resultado.erro);
        toast.error(resultado.erro);
      } else {
        toast.success(mensagemOk);
      }
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 flex-col gap-2 border-b border-border pb-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href={voltarHref} className="hover:underline">
              WhatsApp
            </Link>
            <span aria-hidden="true"> / </span>
            {conversa.telefone_exibicao}
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight">{nome}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tom={conversa.janela_aberta ? "positivo" : "alerta"}>
              {conversa.janela_aberta ? "Janela aberta" : "Janela fechada"}
            </Badge>
            <Badge>{rotuloDoStatus(conversa.status)}</Badge>
            {conversa.assignee ? <Badge tom="marca">Com {conversa.assignee}</Badge> : null}
            {conversa.bot_pausado ? <Badge>Bot pausado</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variante="contorno"
            tamanho="pequeno"
            disabled={pendente}
            onClick={() =>
              executar(() => assumirConversa(slug, conversa.telefone), "Conversa assumida.")
            }
          >
            <UserCheck aria-hidden="true" />
            Assumir
          </Button>
          <Button
            variante="contorno"
            tamanho="pequeno"
            disabled={pendente}
            onClick={() =>
              executar(() => liberarConversa(slug, conversa.telefone), "Conversa liberada para a fila.")
            }
          >
            <UserRoundX aria-hidden="true" />
            Liberar
          </Button>
          <Button
            variante="contorno"
            tamanho="pequeno"
            disabled={pendente}
            onClick={() =>
              executar(() => encerrarConversa(slug, conversa.telefone), "Conversa encerrada.")
            }
          >
            <XCircle aria-hidden="true" />
            Encerrar
          </Button>
        </div>
      </div>

      {erroAcao ? <Alerta>{erroAcao}</Alerta> : null}
      {conversa.aviso_canal ? <Alerta>{conversa.aviso_canal}</Alerta> : null}
      {!conversa.janela_aberta && conversa.aviso_janela ? (
        <Alerta>{conversa.aviso_janela}</Alerta>
      ) : null}

      {conversa.lead ? (
        <aside className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          <p className="font-medium">Venda #{conversa.lead.venda_id}</p>
          <p className="mt-1 text-muted-foreground">
            {[conversa.lead.plano, conversa.lead.status_tratamento, conversa.lead.cpf_cnpj]
              .filter(Boolean)
              .join(" · ") || "Sem detalhes comerciais"}
          </p>
        </aside>
      ) : null}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border border-border bg-card p-3">
        {conversa.mensagens.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Ainda não há mensagens nesta conversa.
          </p>
        ) : (
          conversa.mensagens.map((mensagem) => {
            const saida = mensagem.direcao === "SAIDA";
            return (
              <div
                key={mensagem.id}
                className={cn("flex", saida ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-lg px-3 py-2 text-sm leading-6",
                    saida
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{mensagem.texto || "—"}</p>
                  {mensagem.media_url ? (
                    <p className="mt-1 text-xs opacity-80">Mídia anexada</p>
                  ) : null}
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      saida ? "text-primary-foreground/75" : "text-muted-foreground",
                    )}
                  >
                    {formatarQuando(mensagem.data_hora)}
                    {mensagem.enviado_por ? ` · ${mensagem.enviado_por}` : ""}
                    {!mensagem.sucesso && mensagem.erro ? ` · ${mensagem.erro}` : ""}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={fimRef} />
      </div>

      <form action={acao} className="flex shrink-0 flex-col gap-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="telefone" value={conversa.telefone} />
        {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}
        {estado.erros?.texto ? <Alerta>{estado.erros.texto}</Alerta> : null}
        <Textarea
          name="texto"
          key={estado.ok ? `ok-${conversa.mensagens.length}` : "composer"}
          defaultValue={estado.ok ? "" : (estado.valores?.texto ?? "")}
          placeholder={
            podeTexto
              ? "Escreva a resposta…"
              : "Janela fechada — use um template aprovado para retomar o contato"
          }
          rows={3}
          disabled={!podeTexto || enviando}
          required={podeTexto}
        />
        <div className="flex justify-end">
          <Button type="submit" tamanho="pequeno" disabled={!podeTexto || enviando}>
            {enviando ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Enviando…
              </>
            ) : (
              "Enviar"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
