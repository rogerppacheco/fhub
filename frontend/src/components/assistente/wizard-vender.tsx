"use client";

import { useCallback, useEffect, useState } from "react";

import { usePollingPausado } from "@/hooks/use-polling-pausado";
import { compartilharOuCopiar, copiarLink } from "@/lib/compartilhar-link";
import { qrSvgLocal } from "@/lib/qr-local";
import {
  ETAPAS_VENDA,
  etapa4Habilitada,
  mostrarBannerMfa,
  novaChaveIdempotencia,
  podeAvancar,
  pollingDeveContinuar,
} from "@/lib/vender-wizard";

type Opcao = { id: number; nome: string; valor?: string };
type Rascunho = {
  id: number;
  status: string;
  protocolo_exibicao?: string;
  ordem_servico?: string;
  erro_msg?: string;
  confirmacao?: { status?: string; protocolo?: string } | null;
  pap?: { etapa_atual?: string } | null;
  vender_habilitado?: boolean;
};

type Props = {
  slug: string;
  flagAtiva: boolean;
  onFechar: () => void;
};

export function EstadoPap({
  status,
  etapaPap,
  flagAtiva,
  statusConfirmacao,
  onEnviar,
}: {
  status: string;
  etapaPap?: string;
  flagAtiva: boolean;
  statusConfirmacao: string;
  onEnviar?: () => void;
}) {
  return (
    <div className="space-y-3" data-estado-pap={status}>
      {mostrarBannerMfa(status, etapaPap) ? (
        <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-foreground" data-banner="mfa">
          Aprove a entrada no Microsoft Authenticator. O sistema segue quando a aprovação entrar.
        </div>
      ) : null}
      {status === "ERRO" || etapaPap === "REVISAO_MANUAL" ? (
        <p className="text-sm text-destructive" data-estado="revisao-manual">
          A abertura precisa de revisão manual. Não reenvie o pedido automaticamente.
        </p>
      ) : null}
      <button
        type="button"
        data-acao="enviar-pap"
        disabled={!etapa4Habilitada(statusConfirmacao, flagAtiva)}
        onClick={onEnviar}
        className="h-11 w-full rounded-lg bg-primary text-sm text-primary-foreground disabled:opacity-40"
      >
        Enviar ao PAP
      </button>
    </div>
  );
}

export function WizardVender({ slug, flagAtiva, onFechar }: Props) {
  const [etapa, setEtapa] = useState(1);
  const [cep, setCep] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [referencia, setReferencia] = useState("");
  const [viabilidade, setViabilidade] = useState("");
  const [planoId, setPlanoId] = useState("");
  const [formaId, setFormaId] = useState("");
  const [planos, setPlanos] = useState<Opcao[]>([]);
  const [formas, setFormas] = useState<Opcao[]>([]);
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [telefone, setTelefone] = useState("");
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [urlPublica, setUrlPublica] = useState("");
  const [qr, setQr] = useState("");
  const [aviso, setAviso] = useState("");
  const [chave, setChave] = useState("");
  const pausado = usePollingPausado();
  const statusConfirmacao = rascunho?.confirmacao?.status || "";
  const statusAtual = rascunho?.status || "RASCUNHO";
  const etapaPap = rascunho?.pap?.etapa_atual || "";

  const qs = `slug=${encodeURIComponent(slug)}`;

  const carregarOpcoes = useCallback(async () => {
    const resposta = await fetch(`/api/assistente/vender/opcoes?${qs}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!resposta.ok) return;
    const dados = (await resposta.json()) as { planos?: Opcao[]; formas_pagamento?: Opcao[] };
    setPlanos(dados.planos || []);
    setFormas(dados.formas_pagamento || []);
  }, [qs]);

  const consultarStatus = useCallback(async () => {
    if (!rascunho) return;
    const resposta = await fetch(`/api/assistente/vender/rascunhos/${rascunho.id}/status?${qs}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!resposta.ok) return;
    const dados = (await resposta.json()) as Rascunho;
    setRascunho(dados);
  }, [qs, rascunho]);

  useEffect(() => {
    const statusPoll = etapa >= 3 ? statusConfirmacao || statusAtual : "";
    if (!rascunho || etapa < 3 || !pollingDeveContinuar(statusPoll, pausado)) return;
    const timer = window.setInterval(() => {
      void consultarStatus();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [consultarStatus, etapa, pausado, rascunho, statusAtual, statusConfirmacao]);

  const consultarViabilidade = async () => {
    setAviso("");
    const resposta = await fetch(`/api/assistente/executar?${qs}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto: `VIABILIDADE ${cep} ${numero}` }),
    });
    const dados = (await resposta.json().catch(() => ({}))) as {
      detail?: string;
      resposta?: { resumo?: string; titulo?: string };
      modo?: string;
    };
    if (!resposta.ok) {
      setAviso(dados.detail || "Não foi possível consultar a viabilidade agora.");
      return;
    }
    setViabilidade(dados.resposta?.resumo || dados.resposta?.titulo || "Consulta enviada.");
  };

  const salvarRascunho = async (): Promise<Rascunho | null> => {
    const corpo = {
      endereco_resumo: { cep, numero, complemento, referencia, viabilidade },
      plano_id: planoId || undefined,
      forma_pagamento_id: formaId || undefined,
      dados_cliente: { nome, cpf, telefone },
    };
    const caminho = rascunho
      ? `/api/assistente/vender/rascunhos/${rascunho.id}?${qs}`
      : `/api/assistente/vender/rascunhos?${qs}`;
    const resposta = await fetch(caminho, {
      method: rascunho ? "PATCH" : "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    const dados = (await resposta.json().catch(() => ({}))) as Rascunho & { detail?: string };
    if (!resposta.ok) {
      setAviso(dados.detail || "Não foi possível salvar o rascunho.");
      return null;
    }
    setRascunho(dados);
    return dados;
  };

  const avancar = async () => {
    setAviso("");
    if (!podeAvancar(etapa, { cep, numero, planoId, formaId, nome, cpf, telefone })) {
      setAviso("Preencha os campos obrigatórios desta etapa.");
      return;
    }
    if (etapa === 1) {
      await carregarOpcoes();
    }
    if (etapa === 2) {
      const salvo = await salvarRascunho();
      if (!salvo) return;
    }
    if (etapa === 3) {
      if (urlPublica) {
        if (statusConfirmacao !== "CONFIRMADO") {
          setAviso("Aguarde a confirmação do cliente para continuar.");
          return;
        }
        setEtapa(4);
        return;
      }
      const salvo = await salvarRascunho();
      if (!salvo) return;
      const resposta = await fetch(
        `/api/assistente/vender/rascunhos/${salvo.id}/gerar-confirmacao?${qs}`,
        { method: "POST", credentials: "same-origin" },
      );
      const dados = (await resposta.json().catch(() => ({}))) as Rascunho & {
        detail?: string;
        url_publica?: string;
      };
      if (!resposta.ok || !dados.url_publica) {
        setAviso(dados.detail || "Não foi possível gerar o link de confirmação.");
        return;
      }
      setRascunho(dados);
      const absoluta = new URL(dados.url_publica, window.location.origin).toString();
      setUrlPublica(absoluta);
      setQr(await qrSvgLocal(absoluta));
      return;
    }
    setEtapa((atual) => Math.min(atual + 1, 4));
  };

  const enviarPap = async () => {
    if (!rascunho || !etapa4Habilitada(statusConfirmacao, flagAtiva)) return;
    const chaveEnvio = chave || novaChaveIdempotencia();
    setChave(chaveEnvio);
    const resposta = await fetch(`/api/assistente/vender/rascunhos/${rascunho.id}/enviar-pap?${qs}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chave_idempotencia: chaveEnvio }),
    });
    const dados = (await resposta.json().catch(() => ({}))) as { detail?: string; codigo?: string };
    setAviso(dados.detail || "O envio real ao PAP ainda não está disponível nesta etapa.");
  };

  if (!flagAtiva) {
    return (
      <section className="rounded-lg border border-border bg-card p-4" data-wizard="em-breve">
        <h2 className="text-base font-semibold tracking-tight">Vender</h2>
        <p className="mt-2 text-sm text-muted-foreground">Indisponível no momento. A venda assistida ainda não está liberada.</p>
        <button type="button" className="mt-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground hover:bg-muted" onClick={onFechar}>
          Voltar
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4" data-wizard="vender">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">Vender</h2>
        <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={onFechar}>
          Fechar
        </button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Etapa {etapa} de 4 · {ETAPAS_VENDA[etapa - 1]}
      </p>

      {etapa === 1 ? (
        <div className="mt-3 space-y-2">
          <input value={cep} onChange={(e) => setCep(e.target.value)} placeholder="CEP" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="CEP" />
          <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Número" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Número" />
          <input value={complemento} onChange={(e) => setComplemento(e.target.value)} placeholder="Complemento" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Complemento" />
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Referência" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Referência" />
          <button type="button" className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground hover:bg-muted" onClick={() => void consultarViabilidade()}>
            Consultar viabilidade / DFV
          </button>
          {viabilidade ? <p className="text-sm text-foreground">{viabilidade}</p> : null}
        </div>
      ) : null}

      {etapa === 2 ? (
        <div className="mt-3 space-y-2">
          <select value={planoId} onChange={(e) => setPlanoId(e.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Plano">
            <option value="">Escolha o plano</option>
            {planos.map((plano) => (
              <option key={plano.id} value={String(plano.id)}>
                {plano.nome} {plano.valor ? `· R$ ${plano.valor}` : ""}
              </option>
            ))}
          </select>
          <select value={formaId} onChange={(e) => setFormaId(e.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Forma de pagamento">
            <option value="">Forma de pagamento</option>
            {formas.map((forma) => (
              <option key={forma.id} value={String(forma.id)}>
                {forma.nome}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {etapa === 3 ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Informe só o necessário para a confirmação. CPF e telefone ficam protegidos e não entram no link público.
          </p>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do cliente" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Nome do cliente" />
          <input value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="CPF" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="CPF" />
          <input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="Telefone" className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Telefone" />
          {urlPublica ? (
            <div className="space-y-2 rounded-md border border-border bg-background p-3">
              {qr ? <div className="mx-auto w-40" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
              <p className="break-all text-xs text-muted-foreground">{urlPublica}</p>
              <div className="flex gap-2">
                <button type="button" className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground hover:bg-muted" onClick={() => void copiarLink(urlPublica)}>
                  Copiar link
                </button>
                <button type="button" className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground hover:bg-muted" onClick={() => void compartilharOuCopiar(urlPublica)}>
                  Compartilhar
                </button>
              </div>
              <p className="text-xs text-muted-foreground">Status: {statusConfirmacao || "PENDENTE"}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {etapa === 4 ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-foreground">Status: {statusAtual}</p>
          {rascunho?.ordem_servico ? <p className="text-sm">O.S. {rascunho.ordem_servico}</p> : null}
          {rascunho?.protocolo_exibicao ? <p className="text-sm">Protocolo {rascunho.protocolo_exibicao}</p> : null}
          <EstadoPap
            status={statusAtual}
            etapaPap={etapaPap}
            flagAtiva={flagAtiva}
            statusConfirmacao={statusConfirmacao}
            onEnviar={() => void enviarPap()}
          />
        </div>
      ) : null}

      {aviso ? <p className="mt-3 text-sm text-destructive">{aviso}</p> : null}

      <div className="mt-4 flex gap-2">
        {etapa > 1 ? (
          <button type="button" className="h-11 flex-1 rounded-lg border border-border bg-card text-sm text-foreground hover:bg-muted" onClick={() => setEtapa((atual) => atual - 1)}>
            Voltar
          </button>
        ) : null}
        {etapa < 4 ? (
          <button
            type="button"
            data-acao="avancar"
            disabled={etapa === 3 && Boolean(urlPublica) && statusConfirmacao !== "CONFIRMADO"}
            onClick={() => void avancar()}
            className="h-11 flex-1 rounded-lg bg-primary text-sm text-primary-foreground disabled:opacity-40"
          >
            Continuar
          </button>
        ) : null}
      </div>
    </section>
  );
}
