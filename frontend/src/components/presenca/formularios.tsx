"use client";

import { Camera, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  confirmarDiaPresenca,
  salvarRegistroPresenca,
  type EstadoPresenca,
} from "@/lib/acoes-presenca";
import { hojeIsoSP } from "@/lib/datas";

const INICIAL: EstadoPresenca = {};
const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm";

export function BotaoMarcarPresencaDrawer({
  slug,
  colaboradorId,
  colaboradorNome,
  motivos,
}: {
  slug: string;
  colaboradorId: string;
  colaboradorNome?: string;
  motivos: Array<Record<string, unknown>>;
}) {
  const [aberto, setAberto] = useState(false);
  const [est, acao, pend] = useActionState(
    async (prev: EstadoPresenca, fd: FormData) => {
      const r = await salvarRegistroPresenca(prev, fd);
      if (r.ok) {
        toast.success("Presença registrada com sucesso.");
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
      <Button tamanho="pequeno" disabled={!colaboradorId} onClick={() => setAberto(true)}>
        <Plus aria-hidden="true" />
        Marcar presença
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(v) => {
          if (!v && !pend) setAberto(false);
        }}
        titulo={colaboradorNome ? `Marcar presença — ${colaboradorNome}` : "Marcar presença"}
        rotuloAcao="Salvar"
        formId="form-marcar-presenca"
        loading={pend}
      >
        <form id="form-marcar-presenca" action={acao} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="colaborador" value={colaboradorId} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Data</span>
            <Input name="data" type="date" defaultValue={hoje} required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Situação</span>
            <select name="status" className={CLASSE_SELECT} defaultValue="1">
              <option value="1">Presente</option>
              <option value="0">Ausente</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Motivo (se ausente)</span>
            <select name="motivo" className={CLASSE_SELECT} defaultValue="">
              <option value="">Nenhum motivo</option>
              {motivos.map((m) => (
                <option key={String(m.id)} value={String(m.id)}>
                  {String(m.motivo ?? m.nome ?? m.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Observação</span>
            <Input name="observacao" placeholder="Opcional" />
          </label>
          {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
        </form>
      </Drawer>
    </>
  );
}

export function BotaoConfirmacaoDiaDrawer({ slug }: { slug: string }) {
  const [aberto, setAberto] = useState(false);
  const [est, acao, pend] = useActionState(
    async (prev: EstadoPresenca, fd: FormData) => {
      const r = await confirmarDiaPresenca(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe ?? "Confirmação do dia enviada.");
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
        <Camera aria-hidden="true" />
        Confirmar dia
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(v) => {
          if (!v && !pend) setAberto(false);
        }}
        titulo="Confirmação do dia (selfie)"
        rotuloAcao="Confirmar dia"
        formId="form-confirmar-dia"
        loading={pend}
      >
        <form id="form-confirmar-dia" action={acao} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Data</span>
            <Input name="data" type="date" defaultValue={hoje} required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Foto (selfie)</span>
            <input
              name="foto"
              type="file"
              accept="image/*"
              capture="user"
              className="block h-control-form w-full rounded-md border border-input bg-card px-2 py-1 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1"
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Latitude (opcional)</span>
              <Input name="latitude" placeholder="-19.9208" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Longitude (opcional)</span>
              <Input name="longitude" placeholder="-43.9378" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Observação</span>
            <Input name="observacao" placeholder="Opcional" />
          </label>
          {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
        </form>
      </Drawer>
    </>
  );
}
