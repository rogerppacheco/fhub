"use client";

import { Copy, History, Send, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
      <p className="font-medium">Aguardando aprovação no Microsoft Authenticator</p>
      <p className="mt-1 text-xs">Aprove no celular. Tempo restante: {restante}s.</p>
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
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{card.titulo || "Resposta"}</h3>
          {card.resumo ? <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{card.resumo}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => void copiar()}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 text-xs text-slate-700"
        >
          <Copy className="size-3.5" aria-hidden="true" />
          Copiar resposta
        </button>
      </div>
      {card.badges?.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {card.badges.map((badge) => (
            <span key={badge.texto} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
              {badge.texto}
            </span>
          ))}
        </div>
      ) : null}
      {card.colunas?.length && card.linhas?.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                {card.colunas.map((coluna) => (
                  <th key={coluna} className="px-2 py-1 font-medium">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {card.linhas.map((linha, indice) => (
                <tr key={indice} className="border-b border-slate-100">
                  {linha.map((celula, coluna) => (
                    <td key={coluna} className="px-2 py-1 text-slate-800">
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
          className="mt-2 inline-flex text-sm font-medium text-sky-700 underline"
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
              className="inline-flex h-9 items-center rounded-md border border-slate-200 px-3 text-xs text-slate-800"
            >
              Baixar {arquivo.titulo}
            </button>
          ))}
        </div>
      ) : null}
      {erroDownload ? <p className="mt-2 text-xs text-red-700">{erroDownload}</p> : null}
      {card.aviso ? <p className="mt-2 text-xs text-slate-500">{card.aviso}</p> : null}
    </article>
  );
}

function mascararTextoEnvio(texto: string): string {
  return texto.replace(/\d{11,14}/g, (trecho) =>
    trecho.length === 11 ? `***.***.***-${trecho.slice(-2)}` : trecho.length === 14 ? `**.***.***/****-${trecho.slice(-2)}` : trecho,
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
            resumo: "Disponível na Fase 2.",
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

  return (
    <div className="relative flex min-h-[calc(100dvh-8rem)] flex-col bg-[#F8FAFC] font-[family-name:var(--font-inter)]">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Assistente</h1>
          <p className="text-sm text-slate-600">Consultas da operação direto no navegador.</p>
        </div>
        <div className="flex items-center gap-2">
          <LinksConfirmacao slug={slug} />
          <button
            type="button"
            onClick={() => setGaveta(true)}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm"
          >
            <History className="size-4" aria-hidden="true" />
            Histórico
          </button>
        </div>
      </div>

      {wizardVenda ? (
        <WizardVender slug={slug} flagAtiva={venderHabilitado} onFechar={() => setWizardVenda(false)} />
      ) : null}

      <div className="space-y-3">
        {grupos.map((grupo) => (
          <section key={grupo.categoria}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{grupo.categoria}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {grupo.itens.map((comando) => (
                <button
                  key={comando.codigo}
                  type="button"
                  data-comando={comando.codigo}
                  data-status={comando.status}
                  onClick={() => escolherAtalho(comando)}
                  className={cn(
                    "rounded-xl border bg-white p-3 text-left shadow-sm",
                    comando.status === "em_breve" ? "border-slate-200 opacity-80" : "border-slate-200",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">{comando.titulo}</span>
                    {comando.status === "em_breve" ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">Em breve</span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {comando.status === "em_breve" ? "Disponível na Fase 2" : comando.descricao}
                  </span>
                  {comando.codigo === "STATUS" || comando.codigo === "PEDIDO" ? (
                    <span className="mt-2 block">
                      {consultasPap ? (
                        <span
                          role="button"
                          tabIndex={0}
                          className="text-xs font-medium text-slate-800 underline"
                          onClick={(evento) => {
                            evento.stopPropagation();
                            setTexto(comando.codigo === "STATUS" ? "STATUS ONLINE " : "PEDIDO ONLINE ");
                            setPlaceholder("O.S., pedido ou CPF");
                            inputRef.current?.focus();
                          }}
                          onKeyDown={(evento) => {
                            if (evento.key === "Enter" || evento.key === " ") {
                              evento.preventDefault();
                              evento.stopPropagation();
                              setTexto(comando.codigo === "STATUS" ? "STATUS ONLINE " : "PEDIDO ONLINE ");
                              setPlaceholder("O.S., pedido ou CPF");
                              inputRef.current?.focus();
                            }
                          }}
                        >
                          Consultar ao vivo no PAP
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                          Ao vivo em breve
                        </span>
                      )}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-4 flex-1 space-y-3 overflow-y-auto pb-28">
        {mensagens.map((mensagem) =>
          mensagem.papel === "USER" ? (
            <p key={mensagem.id} className="ml-auto max-w-[85%] rounded-2xl bg-slate-900 px-3 py-2 text-sm text-white">
              {mensagem.texto}
            </p>
          ) : mensagem.card ? (
            <CardResultado key={mensagem.id} card={mensagem.card} slug={slug} />
          ) : null,
        )}
        {etapaAtual === "AGUARDANDO_MFA" ? <BannerMfa expiraEm={mfaExpiraEm} /> : null}
        {enviando ? <p className="text-sm text-slate-500">Consultando…</p> : null}
        {tetoAtingido && jobPendente != null ? (
          <button
            type="button"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            onClick={() => {
              setTetoAtingido(false);
              setEnviando(true);
              void consultarJob(jobPendente);
            }}
          >
            Verificar novamente
          </button>
        ) : null}
        {erro ? <p className="text-sm text-red-700">{erro}</p> : null}
      </div>

      <form
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:left-[var(--sidebar-width,0px)]"
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar();
        }}
      >
        <div className="mx-auto flex max-w-5xl items-center gap-2">
          <input
            ref={inputRef}
            value={texto}
            onChange={(evento) => {
              const valor = evento.target.value;
              setTexto(valor.toUpperCase().startsWith("CREDITO") ? `CREDITO ${mascararCpfDigitado(valor.replace(/^CREDITO\s*/i, ""))}`.trimEnd() : valor);
            }}
            placeholder={placeholder}
            disabled={enviando}
            className="h-12 min-w-0 flex-1 rounded-full border border-slate-300 px-4 text-base outline-none focus:border-slate-500"
            aria-label="Mensagem do assistente"
          />
          <button
            type="submit"
            disabled={enviando || !texto.trim()}
            className="inline-flex size-12 items-center justify-center rounded-full bg-slate-900 text-white disabled:opacity-50"
            aria-label="Enviar"
          >
            <Send className="size-4" aria-hidden="true" />
          </button>
        </div>
      </form>

      {gaveta ? (
        <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/30">
          <aside className="flex h-full w-full max-w-sm flex-col bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Histórico recente</h2>
              <button type="button" onClick={() => setGaveta(false)} aria-label="Fechar histórico">
                <X className="size-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => void limpar()}
              className="mt-3 rounded-md border border-slate-200 px-3 py-2 text-sm"
            >
              Limpar conversa
            </button>
            <ul className="mt-3 space-y-2 overflow-y-auto">
              {historico.map((item) => (
                <li key={item.id} className="rounded-lg border border-slate-100 p-2 text-xs text-slate-700">
                  <span className="font-medium">{item.papel === "USER" ? "Você" : "Assistente"}</span>
                  <p className="mt-1">{item.texto || item.resposta?.resumo || item.resposta?.titulo}</p>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
