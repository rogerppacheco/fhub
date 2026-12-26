"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSinalChamadaWebRtc } from "@/components/session-timeout-guard";
import { marcarChamadaWebRtc } from "@/lib/sessao-cliente";
import {
  edgeTwilioPermitido,
  mensagemErroTwilio,
  type StatusDiscadorTwilio,
} from "@/lib/twilio-dialer";

type TokenResposta = {
  token?: string;
  identity?: string;
  edge?: string;
  empresa_id?: number;
  expires_in?: number;
  provider?: string;
  detail?: string;
};

type IniciarResposta = {
  ligacao_id?: number;
  to_e164?: string;
  caller_id?: string;
  detail?: string;
};

type CallLike = {
  on: (evento: string, cb: (...args: unknown[]) => void) => void;
  mute: (muted: boolean) => void;
  disconnect: () => void;
};

type DeviceLike = {
  connect: (opts: { params: Record<string, string> }) => Promise<CallLike>;
  destroy: () => void;
};

export function useTwilioDialer(slug: string, vendaId: number) {
  const [status, setStatus] = useState<StatusDiscadorTwilio>("ocioso");
  const [erro, setErro] = useState<string | null>(null);
  const [mutado, setMutado] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [ligacaoId, setLigacaoId] = useState<number | null>(null);
  const deviceRef = useRef<DeviceLike | null>(null);
  const callRef = useRef<CallLike | null>(null);
  const timerRef = useRef<number | null>(null);
  useSinalChamadaWebRtc(status);

  const limparTimer = () => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const encerrarLocal = useCallback((proximo: StatusDiscadorTwilio) => {
    marcarChamadaWebRtc(false);
    limparTimer();
    callRef.current = null;
    if (deviceRef.current) {
      try {
        deviceRef.current.destroy();
      } catch {
        /* ignore */
      }
      deviceRef.current = null;
    }
    setMutado(false);
    setStatus(proximo);
  }, []);

  useEffect(() => () => encerrarLocal("encerrada"), [encerrarLocal]);

  const ligar = useCallback(
    async (destino: string) => {
      setErro(null);
      setSegundos(0);
      setStatus("conectando");
      try {
        const inicio = await fetch(`/t/${slug}/auditoria/twilio/iniciar`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ venda_id: vendaId, destination_number: destino }),
        });
        const inicioJson = (await inicio.json().catch(() => ({}))) as IniciarResposta;
        if (!inicio.ok || !inicioJson.ligacao_id || !inicioJson.to_e164) {
          throw new Error(inicioJson.detail || "Não foi possível registrar a ligação.");
        }
        setLigacaoId(inicioJson.ligacao_id);

        const tokenResp = await fetch(`/t/${slug}/auditoria/twilio/token`, {
          method: "POST",
          headers: { Accept: "application/json" },
        });
        const tokenJson = (await tokenResp.json().catch(() => ({}))) as TokenResposta;
        if (!tokenResp.ok || !tokenJson.token) {
          throw new Error(tokenJson.detail || "Não foi possível emitir o token do discador.");
        }

        const { Device } = await import("@twilio/voice-sdk");
        const device = new Device(tokenJson.token, {
          edge: edgeTwilioPermitido(tokenJson.edge),
        }) as unknown as DeviceLike;
        deviceRef.current = device;

        const call = await device.connect({
          params: {
            To: inicioJson.to_e164,
            fhubLigacaoId: String(inicioJson.ligacao_id),
            ...(tokenJson.empresa_id ? { fhubEmpresaId: String(tokenJson.empresa_id) } : {}),
          },
        });
        callRef.current = call;
        setStatus("chamando");

        call.on("ringing", () => setStatus("chamando"));
        call.on("accept", () => {
          setStatus("em_chamada");
          limparTimer();
          timerRef.current = window.setInterval(() => {
            setSegundos((atual) => atual + 1);
          }, 1000);
        });
        call.on("disconnect", () => encerrarLocal("encerrada"));
        call.on("cancel", () => encerrarLocal("encerrada"));
        call.on("reject", () => encerrarLocal("encerrada"));
        call.on("error", (err) => {
          setErro(mensagemErroTwilio(err));
          encerrarLocal("erro");
        });
      } catch (exc) {
        setErro(mensagemErroTwilio(exc));
        encerrarLocal("erro");
      }
    },
    [encerrarLocal, slug, vendaId],
  );

  const mutar = useCallback(() => {
    const proximo = !mutado;
    callRef.current?.mute(proximo);
    setMutado(proximo);
  }, [mutado]);

  const desligar = useCallback(() => {
    try {
      callRef.current?.disconnect();
    } catch {
      /* ignore */
    }
    encerrarLocal("encerrada");
  }, [encerrarLocal]);

  return {
    status,
    erro,
    mutado,
    segundos,
    ligacaoId,
    ligar,
    mutar,
    desligar,
  };
}
