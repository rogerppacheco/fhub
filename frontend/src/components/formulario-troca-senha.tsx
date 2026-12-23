"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useActionState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { trocarSenha } from "@/lib/acoes";
import {
  ESTADO_INICIAL,
  TAMANHO_MINIMO_DA_SENHA,
  type EstadoDoFormulario,
} from "@/lib/formulario";

export function FormularioTrocaSenha() {
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoFormulario, formulario: FormData) => {
      try {
        const resultado = await trocarSenha(anterior, formulario);
        if (resultado?.erro) {
          toast.error(resultado.erro);
        } else {
          toast.success("Senha atualizada com sucesso.");
        }
        return resultado;
      } catch (erro) {
        const digest =
          typeof erro === "object" && erro !== null && "digest" in erro
            ? String((erro as { digest?: unknown }).digest ?? "")
            : "";
        if (digest.startsWith("NEXT_REDIRECT")) {
          toast.success("Senha atualizada com sucesso.");
        }
        throw erro;
      }
    },
    ESTADO_INICIAL,
  );

  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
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
        <Label htmlFor="nova_senha">Nova senha</Label>
        <Input
          id="nova_senha"
          name="nova_senha"
          type="password"
          autoComplete="new-password"
          minLength={TAMANHO_MINIMO_DA_SENHA}
          aria-describedby="dica-da-senha"
          aria-invalid={estado.erro ? true : undefined}
          required
          autoFocus
        />
        <p id="dica-da-senha" className="text-[13px] text-muted-foreground">
          Use pelo menos {TAMANHO_MINIMO_DA_SENHA} caracteres.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmacao_senha">Confirme a nova senha</Label>
        <Input
          id="confirmacao_senha"
          name="confirmacao_senha"
          type="password"
          autoComplete="new-password"
          minLength={TAMANHO_MINIMO_DA_SENHA}
          aria-invalid={estado.erro ? true : undefined}
          required
        />
      </div>

      <Button type="submit" tamanho="grande" disabled={enviando} className="mt-1 w-full">
        {enviando ? (
          <>
            <LoaderCircle className="animate-spin" aria-hidden="true" />
            Salvando…
          </>
        ) : (
          "Salvar nova senha"
        )}
      </Button>
    </form>
  );
}
