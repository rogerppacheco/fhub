"use client";

import { useActionState, useEffect } from "react";

import { Campo, Select, Textarea, atributosDoCampo } from "@/components/ui/campo";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  enviarLembreteInstalacao,
  patchVendaEsteira,
  reagendarClienteLote,
  salvarConfigEsteira,
} from "@/lib/acoes-esteira";
import {
  ACAO_ESTEIRA_INICIAL,
  hojeIsoSaoPaulo,
  idMotivoPendencia,
  idStatusEsteira,
  type ConfigEsteira,
  type PreviaReagendarCliente,
  type VendaEsteira,
} from "@/lib/esteira-modelos";

type StatusOpcao = { id: number; nome: string };
type MotivoOpcao = { id: number; nome: string; tipo_pendencia?: string };

type PropsBase = {
  slug: string;
  aberto: boolean;
  onFechar: () => void;
  onSucesso?: (mensagem: string) => void;
};

/* ---------- Modal Agendamento ---------- */

export function ModalAgendamento(
  props: PropsBase & {
    venda: VendaEsteira | null;
    statusId: number | "";
    wppAtivo: boolean;
    modalKey: number;
  },
) {
  if (!props.aberto || !props.venda) return null;
  return <ModalAgendamentoConteudo key={props.modalKey} {...props} venda={props.venda} />;
}

function ModalAgendamentoConteudo({
  slug,
  onFechar,
  onSucesso,
  venda,
  statusId,
  wppAtivo,
}: PropsBase & {
  venda: VendaEsteira;
  statusId: number | "";
  wppAtivo: boolean;
  modalKey: number;
}) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || `Agendamento salvo (venda #${venda.id}).`);
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso, venda.id]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={`Dados do Agendamento · #${venda.id}`}
      rotuloAcao="Confirmar agendamento"
      formId="form-agendamento-esteira"
      loading={pendente}
    >
      <form id="form-agendamento-esteira" action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <input type="hidden" name="enviar_whatsapp" value={wppAtivo ? "true" : "false"} />
        <Campo id="ag-os" rotulo="Ordem de serviço" erro={estado.erros?.ordem_servico}>
          <Input
            {...atributosDoCampo("ag-os", { erro: estado.erros?.ordem_servico })}
            name="ordem_servico"
            defaultValue={venda.ordem_servico ?? ""}
            required
          />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="ag-data" rotulo="Data">
            <Input
              id="ag-data"
              type="date"
              name="data_agendamento"
              defaultValue={venda.data_agendamento ?? ""}
              required
            />
          </Campo>
          <Campo id="ag-periodo" rotulo="Turno">
            <Select
              id="ag-periodo"
              name="periodo_agendamento"
              defaultValue={(venda.periodo_agendamento || "MANHA").toUpperCase()}
              required
            >
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </Select>
          </Campo>
        </div>
        <Campo id="ag-obs" rotulo="Observações" opcional>
          <Textarea
            id="ag-obs"
            name="observacoes"
            rows={2}
            defaultValue={String(venda.observacoes ?? "")}
          />
        </Campo>
        <p className="text-xs text-muted-foreground">
          WhatsApp automático ao vendedor:{" "}
          <strong className="text-foreground">{wppAtivo ? "Ativado (WPP ON)" : "Desativado (WPP OFF)"}</strong>
        </p>
        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

/* ---------- Modal Instalação ---------- */

export function ModalInstalacao(
  props: PropsBase & {
    venda: VendaEsteira | null;
    statusId: number | "";
    wppAtivo: boolean;
    modalKey: number;
  },
) {
  if (!props.aberto || !props.venda) return null;
  return <ModalInstalacaoConteudo key={props.modalKey} {...props} venda={props.venda} />;
}

function ModalInstalacaoConteudo({
  slug,
  onFechar,
  onSucesso,
  venda,
  statusId,
  wppAtivo,
}: PropsBase & {
  venda: VendaEsteira;
  statusId: number | "";
  wppAtivo: boolean;
  modalKey: number;
}) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || `Instalação confirmada (venda #${venda.id}).`);
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso, venda.id]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={`Confirmar Instalação · #${venda.id}`}
      rotuloAcao="Confirmar instalação"
      formId="form-instalacao-esteira"
      loading={pendente}
    >
      <form id="form-instalacao-esteira" action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <input type="hidden" name="enviar_whatsapp" value={wppAtivo ? "true" : "false"} />
        <Campo id="inst-data" rotulo="Data da instalação">
          <Input
            id="inst-data"
            type="date"
            name="data_instalacao"
            defaultValue={venda.data_instalacao || hojeIsoSaoPaulo()}
            required
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="antecipou_instalacao" value="true" />
          Antecipou instalação
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_boas_vindas" value="true" defaultChecked={wppAtivo} />
          Enviar boas-vindas WhatsApp ao cliente
        </label>
        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

/* ---------- Modal Pendência / Cancelamento ---------- */

export function ModalPendencia(
  props: PropsBase & {
    venda: VendaEsteira | null;
    statusId: number | "";
    motivos: MotivoOpcao[];
    wppAtivo: boolean;
    modalKey: number;
  },
) {
  if (!props.aberto || !props.venda) return null;
  return <ModalPendenciaConteudo key={props.modalKey} {...props} venda={props.venda} />;
}

function ModalPendenciaConteudo({
  slug,
  onFechar,
  onSucesso,
  venda,
  statusId,
  motivos,
  wppAtivo,
}: PropsBase & {
  venda: VendaEsteira;
  statusId: number | "";
  motivos: MotivoOpcao[];
  wppAtivo: boolean;
  modalKey: number;
}) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || `Pendência registrada (venda #${venda.id}).`);
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso, venda.id]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={`Registrar Pendência · #${venda.id}`}
      rotuloAcao="Confirmar"
      formId="form-pendencia-esteira"
      loading={pendente}
    >
      <form id="form-pendencia-esteira" action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <input type="hidden" name="status_esteira" value={statusId || ""} />
        <input type="hidden" name="enviar_whatsapp" value={wppAtivo ? "true" : "false"} />
        <Campo id="pend-motivo" rotulo="Motivo">
          <Select
            id="pend-motivo"
            name="motivo_pendencia"
            required
            defaultValue={String(idMotivoPendencia(venda) || "")}
          >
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
          <Textarea
            id="pend-obs"
            name="observacoes"
            rows={3}
            defaultValue={String(venda.observacoes ?? "")}
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="enviar_whatsapp_cliente"
            value="true"
            defaultChecked={wppAtivo}
          />
          Enviar WhatsApp ao cliente (se motivo CLIENTE)
        </label>
        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

/* ---------- Drawer Editar Venda ---------- */

export function ModalEditarVendaEsteira(
  props: PropsBase & {
    venda: VendaEsteira | null;
    statusLista: StatusOpcao[];
    motivos: MotivoOpcao[];
    wppAtivo: boolean;
    modalKey: number;
  },
) {
  if (!props.aberto || !props.venda) return null;
  return <ModalEditarVendaConteudo key={props.modalKey} {...props} venda={props.venda} />;
}

function ModalEditarVendaConteudo({
  slug,
  onFechar,
  onSucesso,
  venda,
  statusLista,
  motivos,
  wppAtivo,
}: PropsBase & {
  venda: VendaEsteira;
  statusLista: StatusOpcao[];
  motivos: MotivoOpcao[];
  wppAtivo: boolean;
  modalKey: number;
}) {
  const [estado, acao, pendente] = useActionState(patchVendaEsteira, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || `Venda #${venda.id} atualizada.`);
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso, venda.id]);

  return (
    <Drawer
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={`Editar venda #${venda.id}`}
      tamanho="lg"
      rotuloAcao="Salvar alterações"
      formId="form-editar-venda-esteira"
      loading={pendente}
    >
      <form id="form-editar-venda-esteira" action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />

        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <div className="font-semibold text-foreground">
            {venda.cliente_nome_razao_social || "—"}
          </div>
          <div className="mt-0.5 text-muted-foreground tabular-nums">
            {venda.cliente_cpf_cnpj || "—"} · {venda.plano_nome || "—"} · Vendedor:{" "}
            {venda.vendedor_nome || "—"}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="ed-status" rotulo="Status esteira">
            <Select
              id="ed-status"
              name="status_esteira"
              defaultValue={String(idStatusEsteira(venda) || "")}
            >
              {statusLista.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </Select>
          </Campo>
          <Campo id="ed-os" rotulo="Ordem de serviço" opcional>
            <Input id="ed-os" name="ordem_servico" defaultValue={venda.ordem_servico ?? ""} />
          </Campo>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="ed-data-ag" rotulo="Data agendamento" opcional>
            <Input
              id="ed-data-ag"
              type="date"
              name="data_agendamento"
              defaultValue={venda.data_agendamento ?? ""}
            />
          </Campo>
          <Campo id="ed-periodo" rotulo="Turno" opcional>
            <Select
              id="ed-periodo"
              name="periodo_agendamento"
              defaultValue={(venda.periodo_agendamento || "").toUpperCase()}
            >
              <option value="">—</option>
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </Select>
          </Campo>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="ed-motivo" rotulo="Motivo pendência" opcional>
            <Select
              id="ed-motivo"
              name="motivo_pendencia"
              defaultValue={String(idMotivoPendencia(venda) || "")}
            >
              <option value="">Sem motivo</option>
              {motivos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                  {m.tipo_pendencia ? ` (${m.tipo_pendencia})` : ""}
                </option>
              ))}
            </Select>
          </Campo>
          <Campo id="ed-data-inst" rotulo="Data instalação" opcional>
            <Input
              id="ed-data-inst"
              type="date"
              name="data_instalacao"
              defaultValue={venda.data_instalacao ?? ""}
            />
          </Campo>
        </div>

        <Campo id="ed-obs" rotulo="Observações" opcional>
          <Textarea
            id="ed-obs"
            name="observacoes"
            rows={3}
            defaultValue={String(venda.observacoes ?? "")}
          />
        </Campo>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked={wppAtivo} />
          Enviar WhatsApp ao vendedor na mudança
        </label>

        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}

/* ---------- Drawer Config Esteira ---------- */

export function ModalConfigEsteira(
  props: PropsBase & { config: ConfigEsteira | null; modalKey: number },
) {
  if (!props.aberto) return null;
  return <ModalConfigConteudo key={props.modalKey} {...props} />;
}

function ModalConfigConteudo({
  slug,
  onFechar,
  onSucesso,
  config,
}: PropsBase & { config: ConfigEsteira | null; modalKey: number }) {
  const [estado, acao, pendente] = useActionState(salvarConfigEsteira, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || "Configuração WhatsApp salva.");
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso]);

  return (
    <Drawer
      aberto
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
              defaultValue={String(config?.relatorio_pendencia_cliente_horario_1 || "12:00").slice(
                0,
                5,
              )}
            />
          </Campo>
          <Campo id="cfg-h2" rotulo="Horário 2">
            <Input
              id="cfg-h2"
              type="time"
              name="relatorio_pendencia_cliente_horario_2"
              defaultValue={String(config?.relatorio_pendencia_cliente_horario_2 || "18:00").slice(
                0,
                5,
              )}
            />
          </Campo>
        </div>
        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}

/* ---------- Modal Lembrete ---------- */

export function ModalLembrete(props: PropsBase & { modalKey: number }) {
  if (!props.aberto) return null;
  return <ModalLembreteConteudo key={props.modalKey} {...props} />;
}

function ModalLembreteConteudo({
  slug,
  onFechar,
  onSucesso,
}: PropsBase & { modalKey: number }) {
  const [estado, acao, pendente] = useActionState(enviarLembreteInstalacao, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(estado.detalhe || "Lembrete enviado.");
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Enviar lembrete de instalação"
      rotuloAcao="Enviar lembrete"
      formId="form-lembrete-esteira"
      loading={pendente}
    >
      <form id="form-lembrete-esteira" action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <Campo id="lem-data" rotulo="Data do agendamento">
          <Input
            id="lem-data"
            type="date"
            name="data"
            defaultValue={hojeIsoSaoPaulo()}
            required
          />
        </Campo>
        <Campo id="lem-periodo" rotulo="Turno" opcional>
          <Select id="lem-periodo" name="periodo" defaultValue="">
            <option value="">Todos</option>
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
          </Select>
        </Campo>
        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

/* ---------- Modal Prévia + Confirmação Reagendar Cliente ---------- */

export function ModalConfirmarReagendarCliente(
  props: PropsBase & {
    previa: PreviaReagendarCliente | null;
    filtros: {
      status: string;
      search: string;
      periodo_agendamento: string;
      tipo_pendencia: string;
      motivo_pendencia: string;
      data_agendamento_dia: string;
    };
    modalKey: number;
  },
) {
  if (!props.aberto || !props.previa) return null;
  return <ModalReagendarClienteConteudo key={props.modalKey} {...props} previa={props.previa} />;
}

function ModalReagendarClienteConteudo({
  slug,
  onFechar,
  onSucesso,
  previa,
  filtros,
}: PropsBase & {
  previa: PreviaReagendarCliente;
  filtros: {
    status: string;
    search: string;
    periodo_agendamento: string;
    tipo_pendencia: string;
    motivo_pendencia: string;
    data_agendamento_dia: string;
  };
  modalKey: number;
}) {
  const [estado, acao, pendente] = useActionState(reagendarClienteLote, ACAO_ESTEIRA_INICIAL);

  useEffect(() => {
    if (estado.ok) {
      onSucesso?.(
        estado.detalhe || `Reagendamento disparado para ${previa.a_enviar} pedido(s).`,
      );
      onFechar();
    }
  }, [estado.ok, estado.detalhe, onFechar, onSucesso, previa.a_enviar]);

  const bloqueado = previa.a_enviar === 0 || previa.a_enviar > previa.limite;

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Confirmar Reagendamento com Cliente"
      rotuloAcao={bloqueado ? "Nada a enviar" : `Disparar para ${previa.a_enviar} cliente(s)`}
      formId={bloqueado ? undefined : "form-confirmar-reagendar-cliente"}
      loading={pendente}
    >
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-muted-foreground">
          Prévia calculada para os pedidos nos filtros atuais da Esteira:
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
            <div className="text-[11px] uppercase text-muted-foreground">Total no filtro</div>
            <div className="text-lg font-semibold tabular-nums">{previa.total}</div>
          </div>
          <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 dark:border-emerald-800 dark:bg-emerald-950/60">
            <div className="text-[11px] uppercase text-emerald-800 dark:text-emerald-200">
              Elegíveis para envio
            </div>
            <div className="text-lg font-semibold tabular-nums text-emerald-900 dark:text-emerald-100">
              {previa.a_enviar}
            </div>
          </div>
          <div className="rounded-md border border-border px-3 py-2">
            <div className="text-[11px] uppercase text-muted-foreground">Sem telefone</div>
            <div className="text-base font-medium tabular-nums">{previa.sem_telefone}</div>
          </div>
          <div className="rounded-md border border-border px-3 py-2">
            <div className="text-[11px] uppercase text-muted-foreground">Aguardando resposta</div>
            <div className="text-base font-medium tabular-nums">{previa.aguardando_resposta}</div>
          </div>
        </div>

        {previa.a_enviar === 0 ? (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
            Nenhum pedido elegível para envio neste filtro.
          </p>
        ) : previa.a_enviar > previa.limite ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            O lote excede o limite de {previa.limite} envios por vez. Refine os filtros antes de
            disparar.
          </p>
        ) : (
          <form id="form-confirmar-reagendar-cliente" action={acao}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="confirmar" value="true" />
            <input type="hidden" name="status" value={filtros.status} />
            <input type="hidden" name="search" value={filtros.search} />
            <input type="hidden" name="periodo_agendamento" value={filtros.periodo_agendamento} />
            <input type="hidden" name="tipo_pendencia" value={filtros.tipo_pendencia} />
            <input type="hidden" name="motivo_pendencia" value={filtros.motivo_pendencia} />
            <input type="hidden" name="data_agendamento_dia" value={filtros.data_agendamento_dia} />
          </form>
        )}

        {estado.erro ? (
          <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {estado.erro}
          </p>
        ) : null}
      </div>
    </ModalPadrao>
  );
}
