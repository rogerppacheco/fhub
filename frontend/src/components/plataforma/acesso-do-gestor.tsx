"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AcessoInicial } from "@/lib/plataforma-modelos";

const TEMPO_DO_AVISO_MS = 2500;

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sem permissão ou fora de contexto seguro: o valor continua selecionável na tela.
    return false;
  }
}

type AcessoDoGestorProps = {
  acesso: AcessoInicial;
  /** Nome da empresa, para o texto copiado. */
  empresa: string;
  aoConcluir: () => void;
};

/**
 * Usuário e senha temporária do gestor, mostrados uma única vez: a senha não fica
 * guardada em lugar nenhum, então quem fecha esta tela sem anotá-la precisa gerar outra.
 */
export function AcessoDoGestor({ acesso, empresa, aoConcluir }: AcessoDoGestorProps) {
  // Qual item acabou de ser copiado ("usuario", "senha", "tudo"), ou a falha ao copiar.
  const [aviso, setAviso] = useState<{ item: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const espera = setTimeout(() => setAviso(null), TEMPO_DO_AVISO_MS);
    return () => clearTimeout(espera);
  }, [aviso]);

  async function aoCopiar(item: string, texto: string) {
    setAviso({ item, ok: await copiar(texto) });
  }

  const linhas = [
    { item: "usuario", rotulo: "Usuário", valor: acesso.username },
    { item: "senha", rotulo: "Senha temporária", valor: acesso.senha },
  ];
  // Montado no clique: o endereço do Fhub vem do navegador.
  const tudo = () =>
    [
      `Acesso ao Fhub — ${empresa}`,
      `Endereço: ${window.location.origin}/login`,
      `Usuário: ${acesso.username}`,
      `Senha temporária: ${acesso.senha}`,
    ].join("\n");

  return (
    <div className="mt-5 flex flex-col gap-5">
      <dl className="divide-y divide-border rounded-xl border border-border bg-muted/50">
        {linhas.map(({ item, rotulo, valor }) => {
          const copiado = aviso?.ok && aviso.item === item;
          return (
            <div key={item} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-medium text-muted-foreground">{rotulo}</dt>
                <dd className="mt-0.5 font-mono text-[15px] break-all select-all">{valor}</dd>
              </div>
              <Button
                variante="discreto"
                tamanho="icone"
                onClick={() => aoCopiar(item, valor)}
                aria-label={`Copiar ${rotulo.toLowerCase()}`}
                title="Copiar"
              >
                {copiado ? (
                  <Check className="text-success" aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </Button>
            </div>
          );
        })}
      </dl>

      <p className="text-sm leading-6 text-muted-foreground">
        A senha aparece só agora e não fica guardada. Envie os dados ao gestor por um canal
        seguro; no primeiro acesso ele define a própria senha.
      </p>

      <p role="status" className="sr-only">
        {aviso ? (aviso.ok ? "Copiado." : "Não foi possível copiar.") : ""}
      </p>
      {aviso && !aviso.ok ? (
        <p className="text-sm text-destructive">
          Não foi possível copiar automaticamente. Selecione o texto e copie.
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variante="contorno" onClick={() => aoCopiar("tudo", tudo())}>
          {aviso?.ok && aviso.item === "tudo" ? (
            <Check className="text-success" aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )}
          Copiar usuário e senha
        </Button>
        <Button onClick={aoConcluir}>Concluir</Button>
      </div>
    </div>
  );
}
