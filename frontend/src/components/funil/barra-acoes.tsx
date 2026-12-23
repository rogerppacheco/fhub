"use client";

import {
  ChevronDown,
  FileSpreadsheet,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  downloadExcelPapOnline,
  iniciarBuscaPapOnline,
  sincronizarBuscaPapOnline,
  statusBuscaPapOnline,
} from "@/lib/acoes-auditoria";
import {
  assertivaMatchLote,
  dispararTemplatesMassa,
  salvarConfigDisparoFunil,
  type EstadoAcaoFunil,
} from "@/lib/acoes-funil";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";
import type { AbaFunil } from "@/lib/funil-modelos";
import { tipoPapDaAba } from "@/lib/funil-modelos";

const INICIAL: EstadoAcaoFunil = {};
const FORM_CONFIG = "form-config-disparo-funil";

function baixarBase64(base64: string, nome: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  URL.revokeObjectURL(a.href);
}

type Props = {
  slug: string;
  aba: AbaFunil;
  selecionados?: number[];
};

/**
 * Controles compactos de ação do Funil: 1 único CTA primário contextual
 * (`Enviar selecionados (N)` ou `Buscar do PAP`) + `DropdownMenu` agrupando
 * disparo, exportações, Match Assertiva e configurações PAP/Disparo.
 */
export function BarraAcoesFunil({ slug, aba, selecionados = [] }: Props) {
  const [configAberto, setConfigAberto] = useState(false);
  const [configPapAberto, setConfigPapAberto] = useState(false);
  const [confirmarFiltrados, setConfirmarFiltrados] = useState(false);
  const [periodoPap, setPeriodoPap] = useState("hoje");
  const [dataInicioPap, setDataInicioPap] = useState("");
  const [dataFimPap, setDataFimPap] = useState("");
  const [statusPap, setStatusPap] = useState("");
  const [telaLoginPap, setTelaLoginPap] = useState<string | null>(null);
  const [buscaIdAtual, setBuscaIdAtual] = useState<number | null>(null);
  const [buscaParaExcel, setBuscaParaExcel] = useState<number | null>(null);

  const [pendPap, startPap] = useTransition();
  const [baixandoExcel, startDownloadExcel] = useTransition();
  const [pendDisp, startDisp] = useTransition();
  const [pendMatch, startMatch] = useTransition();

  const [, acaoCfg, pendCfg] = useActionState(async (prev: EstadoAcaoFunil, fd: FormData) => {
    const res = await salvarConfigDisparoFunil(prev, fd);
    if (res.ok) {
      toast.success(res.detalhe || "Configuração de disparo salva.");
      setConfigAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);

  const tipo = tipoPapDaAba(aba) || aba.toUpperCase();

  function executarDisparo(modo: "FILTROS" | "IDS") {
    startDisp(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("aba", tipo);
      fd.set("modo", modo);
      if (modo === "IDS") fd.set("ids", selecionados.join(","));
      const res = await dispararTemplatesMassa(INICIAL, fd);
      setConfirmarFiltrados(false);
      if (res.ok) toast.success(res.detalhe || "Disparo iniciado com sucesso.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  function executarMatchAssertiva() {
    startMatch(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      const res = await assertivaMatchLote(INICIAL, fd);
      if (res.ok) toast.success(res.detalhe || "Match Assertiva concluído.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  function exportarFiltrado() {
    const params = new URLSearchParams({ tipo: "pedidos" });
    if (tipoPapDaAba(aba)) params.set("tipo_venda", tipoPapDaAba(aba)!);
    window.open(`/t/${slug}/funil/exportar?${params}`, "_blank");
    toast.success("Exportação do Excel filtrado iniciada.");
  }

  function rodarBuscaPap() {
    setStatusPap("Iniciando busca PAP…");
    setTelaLoginPap(null);
    startPap(async () => {
      const form = new FormData();
      form.set("slug", slug);
      form.set("periodo", periodoPap);
      if (periodoPap === "personalizado") {
        form.set("data_inicio", dataInicioPap);
        form.set("data_fim", dataFimPap);
      }
      const inicio = await iniciarBuscaPapOnline(ACAO_INICIAL, form);
      if (!inicio.ok || !inicio.buscaId) {
        setStatusPap("");
        toast.error(inicio.erro || "Falha ao iniciar busca no PAP.");
        return;
      }
      const buscaId = inicio.buscaId;
      setBuscaIdAtual(buscaId);
      setStatusPap(`Coletando PAP (#${buscaId})…`);

      const prazo = Date.now() + (periodoPap === "personalizado" ? 360_000 : 180_000);
      let ultimo: Record<string, unknown> | null = null;
      while (Date.now() < prazo) {
        await new Promise((r) => setTimeout(r, 3000));
        const st = await statusBuscaPapOnline(slug, buscaId);
        if (!st.ok || !st.status) continue;
        ultimo = st.status;
        if (typeof ultimo.tela_login === "string" && ultimo.tela_login) {
          setTelaLoginPap(ultimo.tela_login);
        }
        const stLower = String(ultimo.status || "").toLowerCase();
        const em =
          Boolean(ultimo.em_andamento) || stLower === "em_andamento" || stLower === "pendente";
        const encontrados = ultimo.encontrados != null ? ` (${ultimo.encontrados})` : "";
        setStatusPap(`Coletando PAP${encontrados}…`);
        if (!em) break;
      }

      if (!ultimo) {
        setStatusPap("");
        toast.error("Não foi possível obter o status da busca PAP.");
        return;
      }
      const statusFinal = String(ultimo.status || "").toLowerCase();
      if (statusFinal === "erro" || statusFinal === "error") {
        setStatusPap("");
        toast.error(String(ultimo.mensagem || "Busca no PAP falhou."));
        return;
      }
      if (ultimo.em_andamento || statusFinal === "em_andamento" || statusFinal === "pendente") {
        setStatusPap("");
        toast.error("A busca ainda está em andamento. Tente novamente em instantes.");
        return;
      }

      setStatusPap("Importando vendas…");
      const sync = await sincronizarBuscaPapOnline(slug, buscaId);
      setStatusPap("");
      setTelaLoginPap(null);
      if (!sync.ok) {
        toast.error(sync.erro || "Coleta concluída, mas falhou ao sincronizar vendas.");
        return;
      }
      toast.success(
        `Busca PAP concluída (${ultimo.encontrados ?? "?"} encontrados, ${ultimo.novos ?? "?"} novos).`,
      );
      setBuscaParaExcel(buscaId);
    });
  }

  function baixarExcelPap(idEspecifico?: number) {
    startDownloadExcel(async () => {
      const dl = await downloadExcelPapOnline(slug, idEspecifico ?? buscaIdAtual ?? undefined);
      setBuscaParaExcel(null);
      if (!dl.ok || !dl.arquivo_base64) {
        toast.error(dl.erro || "Sem arquivo Excel. Execute uma busca PAP antes.");
        return;
      }
      baixarBase64(dl.arquivo_base64, dl.nome_arquivo || "Historico_PAP.xlsx");
      toast.success("Excel do PAP baixado.");
    });
  }

  const temSelecionados = selecionados.length > 0;
  const ocupado = pendPap || pendDisp || pendMatch || baixandoExcel;

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {statusPap ? (
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {statusPap}
          </span>
        ) : null}

        {temSelecionados ? (
          <Button
            type="button"
            tamanho="pequeno"
            disabled={pendDisp}
            onClick={() => executarDisparo("IDS")}
          >
            <Send className="size-3.5" aria-hidden="true" />
            {pendDisp ? "Enviando…" : `Enviar selecionados (${selecionados.length})`}
          </Button>
        ) : (
          <Button type="button" tamanho="pequeno" disabled={pendPap} onClick={rodarBuscaPap}>
            <RefreshCw className={pendPap ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {pendPap ? "Buscando PAP…" : "Buscar do PAP"}
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" tamanho="pequeno" variante="contorno" disabled={ocupado}>
              Ações
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="py-1 text-xs font-medium text-muted-foreground">
              Disparo & Filtros
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setConfirmarFiltrados(true)} disabled={pendDisp}>
              <Send aria-hidden="true" />
              Enviar filtrados (WhatsApp)…
            </DropdownMenuItem>
            {aba === "interesse" ? (
              <DropdownMenuItem onSelect={executarMatchAssertiva} disabled={pendMatch}>
                <Sparkles aria-hidden="true" />
                {pendMatch ? "Executando Match…" : "Match Assertiva"}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={exportarFiltrado}>
              <FileSpreadsheet aria-hidden="true" />
              Excel filtrado
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfigAberto(true)}>
              <Settings2 aria-hidden="true" />
              Configurar disparo…
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="py-1 text-xs font-medium text-muted-foreground">
              PAP Online
            </DropdownMenuLabel>
            {temSelecionados ? (
              <DropdownMenuItem onSelect={rodarBuscaPap} disabled={pendPap}>
                <RefreshCw aria-hidden="true" />
                Buscar do PAP
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => baixarExcelPap()} disabled={baixandoExcel}>
              <FileSpreadsheet aria-hidden="true" />
              Excel PAP
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfigPapAberto(true)}>
              <Settings2 aria-hidden="true" />
              Configurar período PAP…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {telaLoginPap ? (
        <ModalPadrao
          aberto
          onAbertoChange={(aberto) => {
            if (!aberto) setTelaLoginPap(null);
          }}
          titulo="Aprovação Microsoft Authenticator (PAP)"
          subtitulo="Aprove no celular o número exibido abaixo. O sistema continua automaticamente."
          rotuloAcao="Fechar"
          onAcao={() => setTelaLoginPap(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/jpeg;base64,${telaLoginPap}`}
            alt="Tela de aprovação do Microsoft Authenticator"
            className="max-h-80 w-full rounded-lg border border-border object-contain"
          />
        </ModalPadrao>
      ) : null}

      <ModalConfirmacao
        aberto={confirmarFiltrados}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendDisp) setConfirmarFiltrados(false);
        }}
        titulo="Enviar filtrados via WhatsApp"
        descricao={`Confirma iniciar o disparo de templates para todos os registros filtrados da aba ${aba.toUpperCase()}?`}
        rotuloConfirmar="Enviar filtrados"
        loading={pendDisp}
        onConfirmar={() => executarDisparo("FILTROS")}
      />

      <ModalConfirmacao
        aberto={buscaParaExcel !== null}
        onAbertoChange={(aberto) => {
          if (!aberto && !baixandoExcel) setBuscaParaExcel(null);
        }}
        titulo="Baixar Excel do período PAP"
        descricao="A sincronização foi concluída. Deseja baixar agora a planilha Excel no padrão PAP?"
        rotuloConfirmar="Baixar Excel"
        rotuloCancelar="Agora não"
        loading={baixandoExcel}
        onConfirmar={() => baixarExcelPap(buscaParaExcel ?? undefined)}
      />

      <ModalPadrao
        aberto={configPapAberto}
        onAbertoChange={setConfigPapAberto}
        titulo="Configurar período da busca PAP"
        rotuloAcao="Aplicar"
        onAcao={() => setConfigPapAberto(false)}
        className="max-w-md"
      >
        <div className="grid gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Período</span>
            <select
              className={CLASSE_SELECT_FORM}
              value={periodoPap}
              onChange={(e) => setPeriodoPap(e.target.value)}
            >
              <option value="hoje">Hoje</option>
              <option value="ontem">Ontem</option>
              <option value="7dias">7 dias</option>
              <option value="personalizado">Personalizado</option>
            </select>
          </label>
          {periodoPap === "personalizado" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">De</span>
                <Input
                  type="date"
                  value={dataInicioPap}
                  onChange={(e) => setDataInicioPap(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Até</span>
                <Input
                  type="date"
                  value={dataFimPap}
                  onChange={(e) => setDataFimPap(e.target.value)}
                />
              </label>
            </div>
          ) : null}
        </div>
      </ModalPadrao>

      <Drawer
        aberto={configAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendCfg) setConfigAberto(false);
        }}
        titulo="Configurar disparo automático"
        subtitulo={`Regras de autoenvio WhatsApp para a aba ${aba.toUpperCase()}.`}
        tamanho="md"
        rotuloAcao="Salvar config"
        formId={FORM_CONFIG}
        loading={pendCfg}
      >
        <form id={FORM_CONFIG} action={acaoCfg} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="aba" value={tipo} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="ativo" defaultChecked />
            Autoenvio ativo nesta aba
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Limite diário</span>
            <Input name="limite_diario" type="number" defaultValue={200} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Por ciclo</span>
            <Input name="limite_por_ciclo" type="number" defaultValue={40} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="text-muted-foreground">Janela (início–fim)</span>
            <div className="flex gap-2">
              <Input name="hora_inicio" defaultValue="08:00" />
              <Input name="hora_fim" defaultValue="20:00" />
            </div>
          </label>
        </form>
      </Drawer>
    </>
  );
}
