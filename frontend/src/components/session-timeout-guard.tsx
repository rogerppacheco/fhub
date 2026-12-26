"use client";

import { Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { usePageVisibilityIdle } from "@/hooks/use-page-visibility-idle";
import { encerrarSessao } from "@/lib/logout-cliente";
import {
  chamadaWebRtcAtiva,
  gravarAtividade,
  lerAtividadeLocal,
  lerAtividadeSincronizada,
  marcarChamadaWebRtc,
  publicarSessao,
  renovarSessaoUmaVez,
} from "@/lib/sessao-cliente";
import {
  AVISO_RESTANTE_MS,
  CANAL_SESSAO,
  CHAVE_ATIVIDADE,
  THROTTLE_ATIVIDADE_MS,
  criarThrottle,
  deveEncerrarPorInatividade,
  faixaDoEscudo,
  formatarMmSs,
  idleMs,
  lerTimestamp,
  minutosIdle,
  restanteInatividadeMs,
} from "@/lib/sessao-inatividade";
import { cn } from "@/lib/utils";

const CLASSE_FAIXA = {
  verde: "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ambar: "border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  vermelho: "border-destructive/30 bg-destructive/10 text-destructive",
} as const;

type SessionTimeoutGuardProps = {
  /** Troca obrigatória de senha: o prazo de inatividade não derruba a sessão. */
  suspenderExpiracao?: boolean;
};

export function SessionTimeoutGuard({ suspenderExpiracao = false }: SessionTimeoutGuardProps) {
  const router = useRouter();
  const limiteMs = idleMs(minutosIdle(process.env.NEXT_PUBLIC_SESSION_IDLE_MINUTES));
  const [restanteMs, setRestanteMs] = useState(limiteMs);
  const atividadeRef = useRef(0);
  const throttleRef = useRef(criarThrottle(THROTTLE_ATIVIDADE_MS));
  const saindoRef = useRef(false);
  usePageVisibilityIdle();

  const sair = useCallback(
    async (motivo: "inatividade" | "manual") => {
      if (saindoRef.current) return;
      saindoRef.current = true;
      await encerrarSessao();
      const destino = motivo === "inatividade" ? "/login?motivo=inatividade" : "/login";
      router.replace(destino);
      router.refresh();
    },
    [router],
  );

  const registrar = useCallback(
    (forcar = false) => {
      const agora = Date.now();
      if (!throttleRef.current(agora, forcar)) return;
      atividadeRef.current = agora;
      gravarAtividade(agora);
      publicarSessao({ tipo: "atividade", em: agora });
      setRestanteMs(limiteMs);
    },
    [limiteMs],
  );

  const continuar = useCallback(async () => {
    registrar(true);
    await renovarSessaoUmaVez();
  }, [registrar]);

  useEffect(() => {
    const inicial = lerAtividadeSincronizada(Date.now());
    atividadeRef.current = inicial;
    gravarAtividade(inicial);

    const aoAtividade = (evento: Event) => {
      const alvo = evento.target;
      if (alvo instanceof Element && alvo.closest("[data-sessao-ignorar]")) return;
      const continuo = evento.type === "mousemove" || evento.type === "scroll";
      registrar(!continuo);
    };

    const eventos: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "mousemove",
      "scroll",
      "touchstart",
    ];
    eventos.forEach((nome) => window.addEventListener(nome, aoAtividade, { passive: true }));

    const aoStorage = (evento: StorageEvent) => {
      if (evento.key !== CHAVE_ATIVIDADE) return;
      if (evento.newValue == null) {
        void sair("manual");
        return;
      }
      const remoto = lerTimestamp(evento.newValue);
      if (remoto == null) return;
      atividadeRef.current = Math.max(atividadeRef.current, remoto);
      setRestanteMs(restanteInatividadeMs(atividadeRef.current, Date.now(), limiteMs));
    };
    window.addEventListener("storage", aoStorage);

    let canal: BroadcastChannel | null = null;
    try {
      canal = new BroadcastChannel(CANAL_SESSAO);
      canal.onmessage = (evento: MessageEvent<{ tipo?: string; em?: number }>) => {
        if (evento.data?.tipo === "logout") {
          void sair("manual");
          return;
        }
        if (evento.data?.tipo === "atividade" && typeof evento.data.em === "number") {
          atividadeRef.current = Math.max(atividadeRef.current, evento.data.em);
          setRestanteMs(restanteInatividadeMs(atividadeRef.current, Date.now(), limiteMs));
        }
      };
    } catch {
      canal = null;
    }

    const tick = window.setInterval(() => {
      const agora = Date.now();
      const local = lerAtividadeLocal();
      if (local != null) atividadeRef.current = Math.max(atividadeRef.current, local);
      if (chamadaWebRtcAtiva()) {
        atividadeRef.current = agora;
        gravarAtividade(agora);
        setRestanteMs(limiteMs);
        return;
      }
      const restante = restanteInatividadeMs(atividadeRef.current, agora, limiteMs);
      setRestanteMs(restante);
      if (
        deveEncerrarPorInatividade({
          restanteMs: restante,
          chamadaAtiva: chamadaWebRtcAtiva(),
          trocaSenhaObrigatoria: suspenderExpiracao,
        })
      ) {
        void sair("inatividade");
      }
    }, 1000);

    const aoRetomar = () => {
      router.refresh();
    };
    window.addEventListener("fhub:polling-retomado", aoRetomar);

    return () => {
      eventos.forEach((nome) => window.removeEventListener(nome, aoAtividade));
      window.removeEventListener("storage", aoStorage);
      window.removeEventListener("fhub:polling-retomado", aoRetomar);
      window.clearInterval(tick);
      canal?.close();
    };
  }, [limiteMs, registrar, router, sair, suspenderExpiracao]);

  const faixa = faixaDoEscudo(restanteMs);
  const texto = formatarMmSs(restanteMs);
  const avisar = restanteMs > 0 && restanteMs < AVISO_RESTANTE_MS && !suspenderExpiracao;

  return (
    <>
      <button
        type="button"
        data-sessao-ignorar
        onClick={() => void continuar()}
        aria-label={`Sessão: ${texto} restantes. Estou aqui`}
        title="Estou aqui"
        className={cn(
          "inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-medium tabular-nums",
          CLASSE_FAIXA[faixa],
        )}
      >
        <Shield className="size-3.5" aria-hidden="true" />
        <span className="tabular-nums">{texto}</span>
      </button>
      {avisar ? (
        <div
          role="status"
          data-sessao-ignorar
          className="fixed inset-x-0 top-[var(--topbar-height)] z-50 border-b border-destructive/20 bg-card px-3 py-2 shadow-sm sm:px-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-foreground">
              Sua sessão será encerrada em{" "}
              <span className="font-medium tabular-nums">{texto}</span> por inatividade
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" tamanho="pequeno" onClick={() => void continuar()}>
                Continuar conectado
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() => void sair("manual")}
              >
                Sair agora
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Mantém o escudo informado enquanto o discador Twilio estiver em chamada. */
export function useSinalChamadaWebRtc(status: string): void {
  useEffect(() => {
    const ativa = status === "conectando" || status === "chamando" || status === "em_chamada";
    marcarChamadaWebRtc(ativa);
    return () => marcarChamadaWebRtc(false);
  }, [status]);
}
