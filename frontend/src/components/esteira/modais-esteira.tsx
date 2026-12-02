"use client";

import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import {
  enviarLembreteInstalacao,
  patchVendaEsteira,
  salvarConfigEsteira,
} from "@/lib/acoes-esteira";
import { ACAO_ESTEIRA_INICIAL, type ConfigEsteira, type VendaEsteira } from "@/lib/esteira-modelos";

type StatusOpcao = { id: number; nome: string };
type MotivoOpcao = { id: number; nome: string; tipo_pendencia?: string };

type PropsBase = {
  slug: string;
  aberto: boolean;
  onFechar: () => void;
};

export function ModalAgendamento({
  slug,
  aberto,
  onFechar,
  venda,
  statusId,
}: PropsBase & { venda: VendaEsteira | null; statusId: number | "" }) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto || !venda) return null;
  return (
    <Dialogo titulo="Dados do Agendamento" onFechar={onFechar}>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <Campo id="ag-os" rotulo="Ordem de serviço" erro={estado.erros?.ordem_servico}>
          <Input
            {...atributosDoCampo("ag-os", { erro: estado.erros?.ordem_servico })}
            name="ordem_servico"
            defaultValue={venda.ordem_servico ?? ""}
            required
          />
        </Campo>
        <Campo id="ag-data" rotulo="Data">
          <Input id="ag-data" type="date" name="data_agendamento" required />
        </Campo>
        <Campo id="ag-periodo" rotulo="Turno">
          <Select id="ag-periodo" name="periodo_agendamento" defaultValue="MANHA" required>
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
          </Select>
        </Campo>
        <Campo id="ag-obs" rotulo="Observações" opcional>
          <Textarea id="ag-obs" name="observacoes" rows={2} defaultValue={String(venda.observacoes ?? "")} />
        </Campo>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Confirmar" />
      </form>
    </Dialogo>
  );
}

export function ModalInstalacao({
  slug,
  aberto,
  onFechar,
  venda,
  statusId,
}: PropsBase & { venda: VendaEsteira | null; statusId: number | "" }) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto || !venda) return null;
  return (
    <Dialogo titulo="Confirmar Instalação" onFechar={onFechar}>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <Campo id="inst-data" rotulo="Data instalação">
          <Input id="inst-data" type="date" name="data_instalacao" required />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="antecipou_instalacao" value="true" />
          Antecipou instalação
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_boas_vindas" value="true" />
          Enviar boas-vindas WhatsApp
        </label>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Confirmar instalação" />
      </form>
    </Dialogo>
  );
}

export function ModalPendencia({
  slug,
  aberto,
  onFechar,
  venda,
  statusId,
  motivos,
}: PropsBase & {
  venda: VendaEsteira | null;
  statusId: number | "";
  motivos: MotivoOpcao[];
}) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto || !venda) return null;
  return (
    <Dialogo titulo="Registrar Pendência" onFechar={onFechar}>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <Campo id="pend-motivo" rotulo="Motivo">
          <Select id="pend-motivo" name="motivo_pendencia" required defaultValue="">
            <option value="" disabled>
              Selecione…
            </option>
            {motivos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
                {m.tipo_pendencia ? ` (${m.tipo_pendencia})` : ""}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo id="pend-obs" rotulo="Observações" opcional>
          <Textarea id="pend-obs" name="observacoes" rows={3} />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_whatsapp_cliente" value="true" defaultChecked />
          Enviar WhatsApp ao cliente (se motivo CLIENTE)
        </label>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Confirmar" />
      </form>
    </Dialogo>
  );
}

export function ModalEditarVendaEsteira({
  slug,
  aberto,
  onFechar,
  venda,
  statusLista,
}: PropsBase & { venda: VendaEsteira | null; statusLista: StatusOpcao[] }) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto || !venda) return null;
  const statusAtual =
    typeof venda.status_esteira === "object" && venda.status_esteira
      ? venda.status_esteira.id
      : venda.status_esteira_id ?? "";
  return (
    <Dialogo titulo={`Editar venda #${venda.id}`} onFechar={onFechar} largo>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <Campo id="ed-status" rotulo="Status esteira">
          <Select id="ed-status" name="status_esteira" defaultValue={String(statusAtual)}>
            {statusLista.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo id="ed-os" rotulo="O.S." opcional>
          <Input id="ed-os" name="ordem_servico" defaultValue={venda.ordem_servico ?? ""} />
        </Campo>
        <Campo id="ed-obs" rotulo="Observações" opcional>
          <Textarea id="ed-obs" name="observacoes" rows={3} defaultValue={String(venda.observacoes ?? "")} />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
          Enviar WhatsApp ao vendedor na mudança
        </label>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Salvar" />
      </form>
    </Dialogo>
  );
}

export function ModalConfigEsteira({
  slug,
  aberto,
  onFechar,
  config,
}: PropsBase & { config: ConfigEsteira | null }) {
  const [estado, acao, pendente] = useActionState(salvarConfigEsteira, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto) return null;
  return (
    <Dialogo titulo="WhatsApp BackOffice — pendência cliente" onFechar={onFechar}>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <Campo id="cfg-wpp" rotulo="Telefone BackOffice">
          <Input
            id="cfg-wpp"
            name="whatsapp_backoffice"
            defaultValue={config?.whatsapp_backoffice ?? ""}
            placeholder="21999999999"
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="relatorio_pendencia_cliente_ativo"
            value="true"
            defaultChecked={Boolean(config?.relatorio_pendencia_cliente_ativo)}
          />
          Relatório pendências CLIENTE ativo
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="cfg-h1" rotulo="Horário 1">
            <Input
              id="cfg-h1"
              type="time"
              name="relatorio_pendencia_cliente_horario_1"
              defaultValue={String(config?.relatorio_pendencia_cliente_horario_1 || "12:00").slice(0, 5)}
            />
          </Campo>
          <Campo id="cfg-h2" rotulo="Horário 2">
            <Input
              id="cfg-h2"
              type="time"
              name="relatorio_pendencia_cliente_horario_2"
              defaultValue={String(config?.relatorio_pendencia_cliente_horario_2 || "18:00").slice(0, 5)}
            />
          </Campo>
        </div>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Salvar" />
      </form>
    </Dialogo>
  );
}

export function ModalLembrete({ slug, aberto, onFechar }: PropsBase) {
  const [estado, acao, pendente] = useActionState(enviarLembreteInstalacao, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);
  if (!aberto) return null;
  return (
    <Dialogo titulo="Enviar lembrete de instalação" onFechar={onFechar}>
      <form action={acao} className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <Campo id="lem-data" rotulo="Data agendamento">
          <Input id="lem-data" type="date" name="data" required />
        </Campo>
        <Campo id="lem-periodo" rotulo="Turno" opcional>
          <Select id="lem-periodo" name="periodo" defaultValue="">
            <option value="">Todos</option>
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
          </Select>
        </Campo>
        {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        <Rodape onFechar={onFechar} pendente={pendente} rotulo="Enviar" />
      </form>
    </Dialogo>
  );
}

function Dialogo({
  titulo,
  onFechar,
  children,
  largo,
}: {
  titulo: string;
  onFechar: () => void;
  children: React.ReactNode;
  largo?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-lg ${largo ? "max-w-2xl" : "max-w-lg"}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold">{titulo}</h2>
          <Button type="button" variante="discreto" tamanho="icone" onClick={onFechar} aria-label="Fechar">
            ×
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Rodape({
  onFechar,
  pendente,
  rotulo,
}: {
  onFechar: () => void;
  pendente: boolean;
  rotulo: string;
}) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button type="button" variante="contorno" onClick={onFechar}>
        Cancelar
      </Button>
      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando…" : rotulo}
      </Button>
    </div>
  );
}
