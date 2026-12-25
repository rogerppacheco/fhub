"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTwilioDialer } from "@/hooks/use-twilio-dialer";
import { iniciarLigacaoComOpcoes } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";
import {
  formatarCronometro,
  provedorDasOpcoes,
  rotuloStatusDiscador,
  type OpcoesLigacaoContrato,
} from "@/lib/twilio-dialer";

type Props = {
  slug: string;
  vendaId: number;
  telefone1?: string | null;
  telefone2?: string | null;
  aberto: boolean;
  onFechar: () => void;
};

const FORM_ID = "form-ligar-auditoria";

function ModalLigarConteudo({
  slug,
  vendaId,
  telefone1,
  telefone2,
  onFechar,
}: Omit<Props, "aberto">) {
  const router = useRouter();
  const [estado, acao, pendente] = useActionState(iniciarLigacaoComOpcoes, ACAO_INICIAL);
  const [opcoes, setOpcoes] = useState<OpcoesLigacaoContrato | null>(null);
  const [destino, setDestino] = useState(telefone1 || "");
  const discador = useTwilioDialer(slug, vendaId);

  useEffect(() => {
    let cancelado = false;
    fetch(`/t/${slug}/auditoria/opcoes-ligacao`)
      .then((r) => r.json())
      .then((dados: OpcoesLigacaoContrato) => {
        if (!cancelado) setOpcoes(dados);
      })
      .catch(() => {
        if (!cancelado) setOpcoes({});
      });
    return () => {
      cancelado = true;
    };
  }, [slug]);

  useEffect(() => {
    if (discador.status === "encerrada") {
      router.refresh();
    }
  }, [discador.status, router]);

  const provider = provedorDasOpcoes(opcoes);
  const ramais = opcoes?.sonax_ramais || [];
  const webrtc = provider === "twilio" && Boolean(opcoes?.suporta_webrtc);
  const desativado = provider === "desativado";
  const emCurso = discador.status === "conectando" || discador.status === "chamando" || discador.status === "em_chamada";

  if (desativado) {
    return (
      <ModalPadrao
        aberto
        onAbertoChange={(proximo) => {
          if (!proximo) onFechar();
        }}
        titulo="Ligar e gravar"
        subtitulo="Telefonia indisponível"
        rotuloAcao="Fechar"
        onAcao={onFechar}
        acaoDesabilitada={false}
      >
        <p className="text-sm text-muted-foreground">
          A telefonia não está configurada para esta empresa. Peça a um Admin ou à Diretoria para ativar o provedor.
        </p>
      </ModalPadrao>
    );
  }

  if (webrtc) {
    return (
      <ModalPadrao
        aberto
        onAbertoChange={(proximo) => {
          if (!proximo) {
            discador.desligar();
            onFechar();
          }
        }}
        titulo="Ligar e gravar"
        subtitulo="Provedor: TWILIO · WebRTC"
        rotuloAcao={emCurso ? "Desligar" : "Ligar"}
        varianteAcao={emCurso ? "perigo" : "primario"}
        loading={discador.status === "conectando"}
        onAcao={() => {
          if (emCurso) discador.desligar();
          else void discador.ligar(destino);
        }}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {telefone1 ? (
              <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setDestino(telefone1)}>
                Tel 1: {telefone1}
              </Button>
            ) : null}
            {telefone2 ? (
              <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setDestino(telefone2)}>
                Tel 2: {telefone2}
              </Button>
            ) : null}
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Destino</span>
            <Input value={destino} onChange={(e) => setDestino(e.target.value)} required disabled={emCurso} />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <span>
              Status: <strong>{rotuloStatusDiscador(discador.status)}</strong>
            </span>
            <span className="tabular-nums text-muted-foreground">{formatarCronometro(discador.segundos)}</span>
          </div>

          {emCurso ? (
            <Button type="button" variante="contorno" onClick={discador.mutar}>
              {discador.mutado ? "Desmutar" : "Mutar"}
            </Button>
          ) : null}

          {discador.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {discador.erro}
            </p>
          ) : null}
          {discador.status === "encerrada" ? (
            <p role="status" className="text-sm text-muted-foreground">
              Chamada encerrada. A lista de ligações será atualizada para carregar a gravação.
            </p>
          ) : null}
        </div>
      </ModalPadrao>
    );
  }

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Ligar e gravar"
      subtitulo={`Provedor: ${provider.toUpperCase()}`}
      rotuloAcao="Iniciar ligação"
      formId={FORM_ID}
      loading={pendente}
    >
      <form id={FORM_ID} action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={vendaId} />

        <div className="flex flex-wrap gap-1.5">
          {telefone1 ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setDestino(telefone1)}
            >
              Tel 1: {telefone1}
            </Button>
          ) : null}
          {telefone2 ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setDestino(telefone2)}
            >
              Tel 2: {telefone2}
            </Button>
          ) : null}
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Destino</span>
          <Input
            name="destino"
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            required
          />
        </label>

        {provider === "sonax" && ramais.length > 0 ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Ramal Sonax</span>
            <select name="ramal" className={CLASSE_SELECT_FORM} required>
              {ramais.map((r) => (
                <option key={String(r)} value={String(r)}>
                  {String(r)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {provider === "zenvia" ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Número origem (Zenvia)</span>
            <Input name="numero_origem" placeholder="Opcional" />
          </label>
        ) : null}

        {estado.erro ? (
          <p role="alert" className="text-sm text-destructive">
            {estado.erro}
          </p>
        ) : null}
        {estado.ok ? (
          <p role="status" className="text-sm text-muted-foreground">
            {estado.detalhe}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

export function ModalLigar({
  slug,
  vendaId,
  telefone1,
  telefone2,
  aberto,
  onFechar,
}: Props) {
  if (!aberto) return null;
  return (
    <ModalLigarConteudo
      key={`${slug}-${vendaId}`}
      slug={slug}
      vendaId={vendaId}
      telefone1={telefone1}
      telefone2={telefone2}
      onFechar={onFechar}
    />
  );
}
