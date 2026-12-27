"use client";

import { Copy, History, Send, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import {
  agruparComandos,
  type CardAssistente,
  type ComandoCatalogo,
  jobEncerrado,
  mascararCpfDigitado,
  mensagemAmigavel,
  mensagemDownload,
  novaChaveConsulta,
  proximoIntervaloMs,
  segundosAte,
  tetoPollingMs,
  textoDoAtalho,
  urlPermitida,
} from "@/lib/assistente";
import { LinksConfirmacao } from "@/components/assistente/links-confirmacao";
import { WizardVender } from "@/components/assistente/wizard-vender";
import { usePollingPausado, useRetomadaPolling } from "@/hooks/use-polling-pausado";
import { cn } from "@/lib/utils";

type Mensagem = {
  id: string;
  papel: "USER" | "ASSISTANT";
  texto?: string;
  card?: CardAssistente;
};

type ItemHistorico = {
  id: number;
  papel: "USER" | "ASSISTANT";
  texto: string;
  resposta: CardAssistente;
  criado_em: string;
};

type Props = {
  slug: string;
  catalogoInicial?: ComandoCatalogo[];
  consultasPapInicial?: boolean;
};

export function BannerMfa({ expiraEm }: { expiraEm: string | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiraEm]);
  const restante = segundosAte(expiraEm, agora);
  return (
    <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-foreground" role="status">
      <p className="font-medium">Aguardando aprovação no Microsoft Authenticator</p>
      <p className="mt-1 text-xs text-muted-foreground">Aprove no celular. Tempo restante: {restante}s.</p>
    </div>
  );
}

export function CardResultado({ card, slug }: { card: CardAssistente; slug: string }) {
  const [erroDownload, setErroDownload] = useState("");
  const copiar = async () => {
    const texto = card.texto_copia || card.resumo || "";
    if (texto) await navigator.clipboard.writeText(texto);
  };

  const baixar = async (arquivoId: number, titulo: string) => {
    setErroDownload("");
    const resposta = await fetch(
      `/api/assistente/apoia/${arquivoId}/download?slug=${encodeURIComponent(slug)}`,
      { credentials: "same-origin", cache: "no-store" },
    );
    if (!resposta.ok) {
      setErroDownload(mensagemDownload(resposta.status));
      return;
    }
    const blob = await resposta.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = titulo || "arquivo";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="rounded-lg border border-border bg-card p-3 text-foreground">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{card.titulo || "Resposta"}</h3>
          {card.resumo ? <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{card.resumo}</p> : null}
        </div>
        <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => void copiar()}>
          <Copy aria-hidden="true" />
          Copiar resposta
        </Button>
      </div>
      {card.badges?.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {card.badges.map((badge) => (
            <Badge key={badge.texto} tom="neutro">
              {badge.texto}
            </Badge>
          ))}
        </div>
      ) : null}
      {card.colunas?.length && card.linhas?.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                {card.colunas.map((coluna) => (
                  <th key={coluna} className="px-2 py-1 font-medium">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {card.linhas.map((linha, indice) => (
                <tr key={indice} className="border-b border-border">
                  {linha.map((celula, coluna) => (
                    <td key={coluna} className="px-2 py-1 text-foreground">
                      {celula}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {card.links?.filter((link) => urlPermitida(link.url)).map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex text-sm font-medium text-primary underline"
        >
          {link.rotulo}
        </a>
      ))}
      {card.arquivos?.length ? (
        <div className="mt-3 space-y-2">
          {card.arquivos.map((arquivo) => (
            <button
              key={arquivo.id}
              type="button"
              onClick={() => void baixar(arquivo.id, arquivo.titulo)}
              className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-3 text-xs text-foreground hover:bg-muted"
            >
              Baixar {arquivo.titulo}
            </button>
          ))}
        </div>
      ) : null}
      {erroDownload ? <p className="mt-2 text-xs text-destructive">{erroDownload}</p> : null}
      {card.aviso ? <p className="mt-2 text-xs text-muted-foreground">{card.aviso}</p> : null}
    </article>
  );
}

function mascararTextoEnvio(texto: string): string {
  return texto.replace(/\d{11,14}/g, (trecho) =>
    trecho.length === 11 ? `***.***.***-${trecho.slice(-2)}` : trecho.length === 14 ? `**.***.***/****-${trecho.slice(-2)}` : trecho,
  );
}

function CardComando({
  comando,
  consultasPap,
  onEscolher,
  onAoVivo,
}: {
  comando: ComandoCatalogo;
  consultasPap: boolean;
  onEscolher: (comando: ComandoCatalogo) => void;
  onAoVivo: (codigo: string) => void;
}) {
  const indisponivel = comando.status === "em_breve";
  return (
    <button
      type="button"
      data-comando={comando.codigo}
      data-status={comando.status}
      onClick={() => onEscolher(comando)}
      className={cn(
        "rounded-lg border p-3 text-left transition-colors",
        indisponivel
          ? "border-border bg-muted/50 text-muted-foreground"
          : "border-border bg-card text-foreground hover:bg-muted/60",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className={cn("text-sm font-medium", indisponivel ? "text-muted-foreground" : "text-foreground")}>
          {comando.titulo}
        </span>
        {indisponivel ? <Badge tom="neutro">Em breve</Badge> : null}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {indisponivel ? "Indisponível no momento" : comando.descricao}
      </span>
      {comando.codigo === "STATUS" || comando.codigo === "PEDIDO" ? (
        <span className="mt-2 block">
          {consultasPap ? (
            <span
              role="button"
              tabIndex={0}
              className="text-xs font-medium text-primary underline"
              onClick={(evento) => {
                evento.stopPropagation();
                onAoVivo(comando.codigo);
              }}
              onKeyDown={(evento) => {
                if (evento.key === "Enter" || evento.key === " ") {
                  evento.preventDefault();
                  evento.stopPropagation();
                  onAoVivo(comando.codigo);
                }
              }}
            >
              Consultar ao vivo no PAP
            </span>
          ) : (
            <Badge tom="neutro">Ao vivo em breve</Badge>
          )}
        </span>
      ) : null}
    </button>
  );
}

export function PainelAssistente({ slug, catalogoInicial = [], consultasPapInicial = false }: Props) {
  const [comandos, setComandos] = useState<ComandoCatalogo[]>(catalogoInicial);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [historico, setHistorico] = useState<ItemHistorico[]>([]);
  const [texto, setTexto] = useState("");
  const [placeholder, setPlaceholder] = useState("Digite um comando ou uma dúvida");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [gaveta, setGaveta] = useState(false);
  const [wizardVenda, setWizardVenda] = useState(false);
  const [venderHabilitado, setVenderHabilitado] = useState(false);
  const [consultasPap, setConsultasPap] = useState(consultasPapInicial);
  const [jobPendente, setJobPendente] = useState<number | null>(null);
  const [comandoPendente, setComandoPendente] = useState("");
  const [etapaAtual, setEtapaAtual] = useState("");
  const [mfaExpiraEm, setMfaExpiraEm] = useState<string | null>(null);
  const [tetoAtingido, setTetoAtingido] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pollingPausado = usePollingPausado();
  const grupos = useMemo(() => agruparComandos(comandos), [comandos]);

  const carregarHistorico = useCallback(async () => {
    const resposta = await fetch(`/api/assistente/historico?slug=${encodeURIComponent(slug)}`, {
      credentials: "same-origin",
    });
    if (!resposta.ok) return;
    const dados = (await resposta.json()) as { itens?: ItemHistorico[] };
    setHistorico(dados.itens || []);
  }, [slug]);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const resposta = await fetch(`/api/assistente/catalogo?slug=${encodeURIComponent(slug)}`, {
        credentials: "same-origin",
      });
      if (!ativo) return;
      if (!resposta.ok) {
        setErro(mensagemAmigavel(resposta.status));
        return;
      }
      const dados = (await resposta.json()) as {
        comandos?: ComandoCatalogo[];
        vender_habilitado?: boolean;
        consultas_pap_habilitado?: boolean;
      };
      setComandos(dados.comandos || []);
      setVenderHabilitado(Boolean(dados.vender_habilitado));
      setConsultasPap(Boolean(dados.consultas_pap_habilitado));
      await carregarHistorico();
    })();
    return () => {
      ativo = false;
    };
  }, [slug, carregarHistorico]);

  const consultarJob = useCallback(
    async (jobId: number) => {
      const resposta = await fetch(`/api/assistente/jobs/${jobId}?slug=${encodeURIComponent(slug)}`, {
        credentials: "same-origin",
      });
      if (!resposta.ok) {
        setErro(mensagemAmigavel(resposta.status));
        setJobPendente(null);
        setEnviando(false);
        return true;
      }
      const dados = (await resposta.json()) as {
        status?: string;
        resultado?: CardAssistente;
        erro?: string;
        etapa_atual?: string;
        mfa_expira_em?: string | null;
      };
      setEtapaAtual(dados.etapa_atual || "");
      setMfaExpiraEm(dados.mfa_expira_em || null);
      if (!jobEncerrado(dados.status)) return false;
      setMensagens((atual) => [
        ...atual,
        {
          id: `job-${jobId}`,
          papel: "ASSISTANT",
          card: dados.resultado || { titulo: "Consulta", resumo: dados.erro || "Consulta encerrada." },
        },
      ]);
      setJobPendente(null);
      setComandoPendente("");
      setEtapaAtual("");
      setMfaExpiraEm(null);
      setEnviando(false);
      setTetoAtingido(false);
      void carregarHistorico();
      return true;
    },
    [slug, carregarHistorico],
  );

  useEffect(() => {
    if (jobPendente == null || pollingPausado || tetoAtingido) return;
    let cancelado = false;
    let tentativa = 0;
    const inicio = Date.now();
    let timer: number | undefined;

    const ciclo = async () => {
      if (cancelado) return;
      const acabou = await consultarJob(jobPendente);
      if (cancelado || acabou) return;
      if (Date.now() - inicio >= tetoPollingMs(comandoPendente)) {
        setTetoAtingido(true);
        setEnviando(false);
        return;
      }
      const espera = proximoIntervaloMs(tentativa);
      tentativa += 1;
      timer = window.setTimeout(() => void ciclo(), espera);
    };

    timer = window.setTimeout(() => void ciclo(), proximoIntervaloMs(0));
    return () => {
      cancelado = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [jobPendente, pollingPausado, tetoAtingido, consultarJob, comandoPendente]);

  useRetomadaPolling(() => {
    if (jobPendente != null) void consultarJob(jobPendente);
  });

  const escolherAtalho = (comando: ComandoCatalogo) => {
    const atalho = textoDoAtalho(comando);
    setPlaceholder(atalho.placeholder);
    if (comando.codigo === "VENDER") {
      setErro("");
      setWizardVenda(true);
      return;
    }
    if (comando.codigo === "CREDITO" && consultasPap) {
      setErro("");
      setTexto("CREDITO ");
      setPlaceholder("CPF");
      inputRef.current?.focus();
      return;
    }
    if (comando.status === "em_breve") {
      setErro("");
      setMensagens((atual) => [
        ...atual,
        {
          id: `breve-${comando.codigo}-${Date.now()}`,
          papel: "ASSISTANT",
          card: {
            titulo: comando.titulo,
            resumo: "Indisponível no momento.",
            aviso: comando.descricao,
            badges: [{ texto: "Em breve", tom: "neutro" }],
          },
        },
      ]);
      return;
    }
    setTexto(atalho.texto);
    inputRef.current?.focus();
    if (comando.exige_input === "nenhum") {
      void enviar(atalho.texto);
    }
  };

  const enviar = async (valor?: string) => {
    const conteudo = (valor ?? texto).trim();
    if (!conteudo || enviando) return;
    const comandoDigitado = conteudo.split(/\s+/)[0]?.toUpperCase() || "";
    const pap =
      comandoDigitado === "CREDITO" ||
      conteudo.toUpperCase().startsWith("STATUS ONLINE") ||
      conteudo.toUpperCase().startsWith("PEDIDO ONLINE");
    setEnviando(true);
    setErro("");
    setTetoAtingido(false);
    setMensagens((atual) => [...atual, { id: `u-${Date.now()}`, papel: "USER", texto: mascararTextoEnvio(conteudo) }]);
    setTexto("");
    try {
      const resposta = await fetch(`/api/assistente/executar?slug=${encodeURIComponent(slug)}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto: conteudo,
          ...(pap ? { chave_idempotencia: novaChaveConsulta() } : {}),
        }),
      });
      const dados = (await resposta.json().catch(() => ({}))) as {
        detail?: string;
        modo?: string;
        resposta?: CardAssistente;
        job_id?: number;
      };
      if (!resposta.ok) {
        setErro(dados.detail || mensagemAmigavel(resposta.status));
        setEnviando(false);
        return;
      }
      if (dados.modo === "ASYNC" && dados.job_id) {
        setComandoPendente(pap ? (conteudo.toUpperCase().startsWith("STATUS") ? "STATUS_ONLINE" : conteudo.toUpperCase().startsWith("PEDIDO ONLINE") ? "PEDIDO_ONLINE" : "CREDITO") : comandoDigitado);
        setJobPendente(dados.job_id);
        return;
      }
      if (dados.resposta) {
        setMensagens((atual) => [...atual, { id: `a-${Date.now()}`, papel: "ASSISTANT", card: dados.resposta }]);
      }
      setEnviando(false);
      void carregarHistorico();
    } catch {
      setErro(mensagemAmigavel(0));
      setEnviando(false);
    }
  };

  const limpar = async () => {
    const resposta = await fetch(`/api/assistente/historico?slug=${encodeURIComponent(slug)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!resposta.ok) {
      setErro(mensagemAmigavel(resposta.status));
      return;
    }
    setMensagens([]);
    setHistorico([]);
  };

  const prepararAoVivo = (codigo: string) => {
    setTexto(codigo === "STATUS" ? "STATUS ONLINE " : "PEDIDO ONLINE ");
    setPlaceholder("O.S., pedido ou CPF");
    inputRef.current?.focus();
  };

  return (
    <div className="flex h-[calc(100dvh-var(--topbar-height)-2rem)] min-h-0 flex-col gap-4 overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-5.25rem)]">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight">Assistente</h1>
          <p className="mt-1 text-sm text-muted-foreground">Consultas da operação direto no navegador.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LinksConfirmacao slug={slug} />
          <Button type="button" variante="contorno" onClick={() => setGaveta(true)}>
            <History aria-hidden="true" />
            Histórico
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pb-2">
        {wizardVenda ? (
          <WizardVender slug={slug} flagAtiva={venderHabilitado} onFechar={() => setWizardVenda(false)} />
        ) : null}

        {grupos.map((grupo) => {
          const disponiveis = grupo.itens.filter((comando) => comando.status !== "em_breve");
          const indisponiveis = grupo.itens.filter((comando) => comando.status === "em_breve");
          return (
            <section key={grupo.categoria} className="space-y-2">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{grupo.categoria}</h2>
              {disponiveis.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {disponiveis.map((comando) => (
                    <CardComando
                      key={comando.codigo}
                      comando={comando}
                      consultasPap={consultasPap}
                      onEscolher={escolherAtalho}
                      onAoVivo={prepararAoVivo}
                    />
                  ))}
                </div>
              ) : null}
              {indisponiveis.length > 0 ? (
                <details className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                    Recursos indisponíveis
                  </summary>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {indisponiveis.map((comando) => (
                      <CardComando
                        key={comando.codigo}
                        comando={comando}
                        consultasPap={consultasPap}
                        onEscolher={escolherAtalho}
                        onAoVivo={prepararAoVivo}
                      />
                    ))}
                  </div>
                </details>
              ) : null}
            </section>
          );
        })}

        <div className="space-y-3">
          {mensagens.map((mensagem) =>
            mensagem.papel === "USER" ? (
              <p key={mensagem.id} className="ml-auto max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">
                {mensagem.texto}
              </p>
            ) : mensagem.card ? (
              <CardResultado key={mensagem.id} card={mensagem.card} slug={slug} />
            ) : null,
          )}
          {etapaAtual === "AGUARDANDO_MFA" ? <BannerMfa expiraEm={mfaExpiraEm} /> : null}
          {enviando ? <p className="text-sm text-muted-foreground">Consultando…</p> : null}
          {tetoAtingido && jobPendente != null ? (
            <Button
              type="button"
              variante="contorno"
              onClick={() => {
                setTetoAtingido(false);
                setEnviando(true);
                void consultarJob(jobPendente);
              }}
            >
              Verificar novamente
            </Button>
          ) : null}
          {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
        </div>
      </div>

      <form
        className="sticky bottom-0 z-10 shrink-0 border-t border-border bg-card pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar();
        }}
      >
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={texto}
            onChange={(evento) => {
              const valor = evento.target.value;
              setTexto(valor.toUpperCase().startsWith("CREDITO") ? `CREDITO ${mascararCpfDigitado(valor.replace(/^CREDITO\s*/i, ""))}`.trimEnd() : valor);
            }}
            placeholder={placeholder}
            disabled={enviando}
            className="h-11 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-60"
            aria-label="Mensagem do assistente"
          />
          <button
            type="submit"
            disabled={enviando || !texto.trim()}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            aria-label="Enviar"
          >
            <Send className="size-4" aria-hidden="true" />
          </button>
        </div>
      </form>

      {gaveta ? (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/45 dark:bg-black/65">
          <aside className="flex h-full w-full max-w-sm flex-col border-l border-border bg-card p-4 text-foreground shadow-flutuante">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">Histórico recente</h2>
              <button
                type="button"
                onClick={() => setGaveta(false)}
                aria-label="Fechar histórico"
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <Button type="button" variante="contorno" className="mt-3" onClick={() => void limpar()}>
              Limpar conversa
            </Button>
            <ul className="mt-3 space-y-2 overflow-y-auto">
              {historico.map((item) => (
                <li key={item.id} className="rounded-lg border border-border bg-background p-2 text-xs text-foreground">
                  <span className="font-medium">{item.papel === "USER" ? "Você" : "Assistente"}</span>
                  <p className="mt-1 text-muted-foreground">{item.texto || item.resposta?.resumo || item.resposta?.titulo}</p>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
