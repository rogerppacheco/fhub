"use client";

import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { entrar } from "@/lib/acoes";
import { ESTADO_INICIAL } from "@/lib/formulario";

/** Leva adiante o destino pedido antes do login (`/login?proximo=/t/acme`). */
function CampoProximo() {
  const proximo = useSearchParams().get("proximo");
  return proximo ? <input type="hidden" name="proximo" value={proximo} /> : null;
}

function AvisoInatividade() {
  const motivo = useSearchParams().get("motivo");
  if (motivo !== "inatividade") return null;
  return (
    <p
      role="status"
      className="rounded-lg border border-border bg-muted px-3.5 py-3 text-sm text-foreground"
    >
      Sua sessão foi encerrada por inatividade. Entre de novo para continuar.
    </p>
  );
}

export function FormularioLogin() {
  const [estado, acao, enviando] = useActionState(entrar, ESTADO_INICIAL);
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      {/* A URL só é conhecida no navegador: o campo fica fora da parte estática. */}
      <Suspense fallback={null}>
        <CampoProximo />
        <AvisoInatividade />
      </Suspense>

      {estado.erro ? (
        <p
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/8 px-3.5 py-3 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {estado.erro}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="usuario">Usuário ou e-mail</Label>
        <Input
          id="usuario"
          name="usuario"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          defaultValue={estado.valores?.usuario}
          aria-invalid={estado.erro ? true : undefined}
          required
          autoFocus
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="senha">Senha</Label>
        <div className="relative">
          <Input
            id="senha"
            name="senha"
            type={senhaVisivel ? "text" : "password"}
            autoComplete="current-password"
            aria-invalid={estado.erro ? true : undefined}
            className="pr-11"
            required
          />
          <button
            type="button"
            onClick={() => setSenhaVisivel((visivel) => !visivel)}
            aria-label={senhaVisivel ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={senhaVisivel}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            {senhaVisivel ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <Button type="submit" tamanho="grande" disabled={enviando} className="mt-1 w-full">
        {enviando ? (
          <>
            <LoaderCircle className="animate-spin" aria-hidden="true" />
            Entrando…
          </>
        ) : (
          "Entrar"
        )}
      </Button>
    </form>
  );
}
