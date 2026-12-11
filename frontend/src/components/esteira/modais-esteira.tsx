"use client";

import { useActionState, useEffect } from "react";

import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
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

  return (
    <ModalPadrao
      aberto={aberto && Boolean(venda)}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Dados do Agendamento"
      rotuloAcao="Confirmar"
      formId="form-agendamento-esteira"
      loading={pendente}
    >
      {venda ? (
        <form
          key={venda.id}
          id="form-agendamento-esteira"
          action={acao}
          className="flex flex-col gap-3"
        >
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
            <Textarea
              id="ag-obs"
              name="observacoes"
              rows={2}
              defaultValue={String(venda.observacoes ?? "")}
            />
          </Campo>
          {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        </form>
      ) : null}
    </ModalPadrao>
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

  return (
    <ModalPadrao
      aberto={aberto && Boolean(venda)}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Confirmar Instalação"
      rotuloAcao="Confirmar instalação"
      formId="form-instalacao-esteira"
      loading={pendente}
    >
      {venda ? (
        <form
          key={venda.id}
          id="form-instalacao-esteira"
          action={acao}
          className="flex flex-col gap-3"
        >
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
        </form>
      ) : null}
    </ModalPadrao>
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

  return (
    <ModalPadrao
      aberto={aberto && Boolean(venda)}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Registrar Pendência"
      rotuloAcao="Confirmar"
      formId="form-pendencia-esteira"
      loading={pendente}
    >
      {venda ? (
        <form
          key={venda.id}
          id="form-pendencia-esteira"
          action={acao}
          className="flex flex-col gap-3"
        >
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
        </form>
      ) : null}
    </ModalPadrao>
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
  const statusAtual =
    venda && typeof venda.status_esteira === "object" && venda.status_esteira
      ? venda.status_esteira.id
      : (venda?.status_esteira_id ?? "");

  return (
    <Drawer
      aberto={aberto && Boolean(venda)}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={venda ? `Editar venda #${venda.id}` : "Editar venda"}
      tamanho="lg"
      rotuloAcao="Salvar"
      formId="form-editar-venda-esteira"
      loading={pendente}
    >
      {venda ? (
        <form
          key={venda.id}
          id="form-editar-venda-esteira"
          action={acao}
          className="flex flex-col gap-3"
        >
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
            <Textarea
              id="ed-obs"
              name="observacoes"
              rows={3}
              defaultValue={String(venda.observacoes ?? "")}
            />
          </Campo>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
            Enviar WhatsApp ao vendedor na mudança
          </label>
          {estado.erro ? <p className="text-sm text-destructive">{estado.erro}</p> : null}
        </form>
      ) : null}
    </Drawer>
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

  return (
    <Drawer
      aberto={aberto}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="WhatsApp BackOffice — pendência cliente"
      tamanho="md"
      rotuloAcao="Salvar"
      formId="form-config-esteira"
      loading={pendente}
    >
      <form id="form-config-esteira" action={acao} className="flex flex-col gap-3">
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
      </form>
    </Drawer>
  );
}

export function ModalLembrete({ slug, aberto, onFechar }: PropsBase) {
  const [estado, acao, pendente] = useActionState(enviarLembreteInstalacao, ACAO_ESTEIRA_INICIAL);
  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);

  return (
    <ModalPadrao
      aberto={aberto}
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Enviar lembrete de instalação"
      rotuloAcao="Enviar"
      formId="form-lembrete-esteira"
      loading={pendente}
    >
      <form id="form-lembrete-esteira" action={acao} className="flex flex-col gap-3">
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
      </form>
    </ModalPadrao>
  );
}
