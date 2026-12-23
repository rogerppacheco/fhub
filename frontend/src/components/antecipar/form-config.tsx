"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { salvarConfigAntecipar, type EstadoAntecipar } from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

type Grupo = { id: number; nome: string };

type Props = {
  slug: string;
  config: Record<string, unknown>;
};

export function FormConfigAntecipar({ slug, config }: Props) {
  const [est, acao, pend] = useActionState(
    async (prev: EstadoAntecipar, fd: FormData) => {
      const r = await salvarConfigAntecipar(prev, fd);
      if (r.ok) toast.success(r.detalhe || "Configuração salva com sucesso.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );
  const podeEditar = Boolean(config.pode_editar);
  const grupos = Array.isArray(config.grupos) ? (config.grupos as Grupo[]) : [];
  const [grupoIds, setGrupoIds] = useState<string[]>(
    Array.isArray(config.grupo_ids) ? (config.grupo_ids as number[]).map(String) : [],
  );
  const horarios = Array.isArray(config.relatorio_esteira_horarios)
    ? (config.relatorio_esteira_horarios as string[]).join(",")
    : String(config.relatorio_esteira_horario_1 || "17:20");
  const telefones = Array.isArray(config.telefones_destino)
    ? (config.telefones_destino as string[]).join(", ")
    : "";

  if (!podeEditar) {
    return (
      <dl className="grid gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Nome GC</dt>
          <dd className="font-medium">{String(config.nome_gc || "—")}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Telefone GC</dt>
          <dd className="font-medium">{String(config.telefone_gc || "—")}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">E-mail GC</dt>
          <dd className="font-medium">{String(config.email_gc || "—")}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Relatório esteira</dt>
          <dd className="font-medium">{config.relatorio_esteira_gc_ativo ? "Ativo" : "Inativo"}</dd>
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Somente Diretoria, Admin ou BackOffice podem editar esta configuração.
        </p>
      </dl>
    );
  }

  return (
    <form action={acao} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="grupo_ids" value={grupoIds.join(",")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Nome GC</span>
          <Input name="nome_gc" defaultValue={String(config.nome_gc || "")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Telefone GC</span>
          <Input name="telefone_gc" defaultValue={String(config.telefone_gc || "")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">E-mail GC</span>
          <Input name="email_gc" type="email" defaultValue={String(config.email_gc || "")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Horários relatório (HH:MM, vírgula)</span>
          <Input name="relatorio_esteira_horarios" defaultValue={horarios} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="text-muted-foreground">Telefones destino (vírgula)</span>
          <Input name="telefones_destino" defaultValue={telefones} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="text-muted-foreground">Grupos destino</span>
          <select
            multiple
            size={Math.min(5, Math.max(3, grupos.length || 3))}
            value={grupoIds}
            aria-label="Grupos destino"
            onChange={(e) =>
              setGrupoIds(Array.from(e.currentTarget.selectedOptions).map((o) => o.value))
            }
            className="min-h-control-form rounded-md border border-input bg-card px-2 py-1 text-sm text-foreground"
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            Segure Ctrl para selecionar vários.
          </span>
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="relatorio_esteira_gc_ativo"
            value="1"
            defaultChecked={Boolean(config.relatorio_esteira_gc_ativo)}
          />
          Relatório diário esteira
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="sem_slot_email_gc_ativo"
            value="1"
            defaultChecked={config.sem_slot_email_gc_ativo !== false}
          />
          Sem SLOT por e-mail
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="teams_notificacao_ativo"
            value="1"
            defaultChecked={Boolean(config.teams_notificacao_ativo)}
          />
          Notificação Teams
        </label>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar configuração"}
        </Button>
        {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      </div>
    </form>
  );
}
