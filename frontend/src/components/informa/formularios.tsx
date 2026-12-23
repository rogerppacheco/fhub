"use client";

import { Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { criarComunicado, type EstadoInforma } from "@/lib/acoes-informa";
import { hojeIsoSP } from "@/lib/datas";

const INICIAL: EstadoInforma = {};

const OPCOES_PERFIL = [
  { valor: "TODOS", rotulo: "Todos os perfis" },
  { valor: "VENDEDOR", rotulo: "Vendedores" },
  { valor: "SUPERVISOR", rotulo: "Supervisores" },
  { valor: "BACKOFFICE", rotulo: "Backoffice" },
  { valor: "DIRETORIA", rotulo: "Diretoria" },
];

const OPCOES_CANAL = [
  { valor: "TODOS", rotulo: "Todos os canais" },
  { valor: "PAP", rotulo: "PAP" },
  { valor: "DIGITAL", rotulo: "Digital" },
  { valor: "RECEPTIVO", rotulo: "Receptivo" },
  { valor: "PARCEIRO", rotulo: "Parceiro" },
];

const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm text-foreground";

export function BotaoNovoComunicadoDrawer({ slug }: { slug: string }) {
  const [aberto, setAberto] = useState(false);
  const [est, acao, pend] = useActionState(
    async (prev: EstadoInforma, fd: FormData) => {
      const r = await criarComunicado(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe || "Comunicado programado com sucesso.");
        setAberto(false);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );
  const hoje = hojeIsoSP();

  return (
    <>
      <Button tamanho="pequeno" onClick={() => setAberto(true)}>
        <Plus aria-hidden="true" />
        Novo comunicado
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(v) => {
          if (!v && !pend) setAberto(false);
        }}
        titulo="Novo comunicado"
        subtitulo="Agende ou dispare um aviso pelo WhatsApp para a equipe."
        rotuloAcao="Criar comunicado"
        formId="form-novo-comunicado"
        loading={pend}
      >
        <form id="form-novo-comunicado" action={acao} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Título interno</span>
            <Input name="titulo" placeholder="Ex.: Aviso de fechamento de meta" required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Mensagem WhatsApp</span>
            <textarea
              name="mensagem"
              required
              rows={4}
              placeholder="Escreva a mensagem que será enviada…"
              className="rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground"
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Data programada</span>
              <Input name="data_programada" type="date" defaultValue={hoje} required />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Hora programada</span>
              <Input name="hora_programada" type="time" defaultValue="10:00" required />
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Perfil destino</span>
              <select
                name="perfil_destino"
                defaultValue="TODOS"
                aria-label="Perfil destino"
                className={CLASSE_SELECT}
              >
                {OPCOES_PERFIL.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Canal alvo</span>
              <select
                name="canal_alvo"
                defaultValue="TODOS"
                aria-label="Canal alvo"
                className={CLASSE_SELECT}
              >
                {OPCOES_CANAL.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
        </form>
      </Drawer>
    </>
  );
}
