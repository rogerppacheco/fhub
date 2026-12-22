"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  downloadExcelPapOnline,
  iniciarBuscaPapOnline,
  sincronizarBuscaPapOnline,
  statusBuscaPapOnline,
} from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Props = { slug: string };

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

export function PapOnlineAuditoria({ slug }: Props) {
  const [pendente, startTransition] = useTransition();
  const [periodo, setPeriodo] = useState("hoje");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [telaLogin, setTelaLogin] = useState<string | null>(null);
  const [buscaIdAtual, setBuscaIdAtual] = useState<number | null>(null);
  const [configAberto, setConfigAberto] = useState(false);
  const [buscaParaExcel, setBuscaParaExcel] = useState<number | null>(null);
  const [baixandoExcel, startDownloadExcel] = useTransition();

  function rodarBusca() {
    setErro("");
    setMensagem("Iniciando busca PAP…");
    setTelaLogin(null);
    startTransition(async () => {
      const form = new FormData();
      form.set("slug", slug);
      form.set("periodo", periodo);
      if (periodo === "personalizado") {
        form.set("data_inicio", dataInicio);
        form.set("data_fim", dataFim);
      }
      const inicio = await iniciarBuscaPapOnline(ACAO_INICIAL, form);
      if (!inicio.ok || !inicio.buscaId) {
        setErro(inicio.erro || "Falha ao iniciar.");
        setMensagem("");
        return;
      }
      const buscaId = inicio.buscaId;
      setBuscaIdAtual(buscaId);
      setMensagem(`Coletando PAP (#${buscaId})…`);

      const prazo = Date.now() + (periodo === "personalizado" ? 360_000 : 180_000);
      let ultimo: Record<string, unknown> | null = null;
      while (Date.now() < prazo) {
        await new Promise((r) => setTimeout(r, 3000));
        const st = await statusBuscaPapOnline(slug, buscaId);
        if (!st.ok || !st.status) continue;
        ultimo = st.status;
        if (typeof ultimo.tela_login === "string" && ultimo.tela_login) {
          setTelaLogin(ultimo.tela_login);
        }
        const status = String(ultimo.status || "").toLowerCase();
        const em =
          Boolean(ultimo.em_andamento) ||
          status === "em_andamento" ||
          status === "pendente";
        const encontrados =
          ultimo.encontrados != null ? ` (${ultimo.encontrados})` : "";
        setMensagem(`Coletando PAP${encontrados}…`);
        if (!em) break;
      }

      if (!ultimo) {
        setErro("Não foi possível obter o status da busca.");
        setMensagem("");
        return;
      }

      const statusFinal = String(ultimo.status || "").toLowerCase();
      if (statusFinal === "erro" || statusFinal === "error") {
        setErro(String(ultimo.mensagem || "Busca no PAP falhou."));
        setMensagem("");
        return;
      }
      if (
        ultimo.em_andamento ||
        statusFinal === "em_andamento" ||
        statusFinal === "pendente"
      ) {
        setErro("A busca ainda está em andamento. Tente novamente em alguns minutos.");
        setMensagem("");
        return;
      }

      setMensagem("Importando vendas…");
      const sync = await sincronizarBuscaPapOnline(slug, buscaId);
      if (!sync.ok) {
        setErro(sync.erro || "Coleta OK, mas falhou ao criar vendas.");
        setMensagem("");
        return;
      }

      const encontrados = ultimo.encontrados ?? "?";
      const novos = ultimo.novos ?? "?";
      setMensagem(
        `Busca concluída. Encontrados: ${encontrados}. Novos: ${novos}. ${sync.detalhe || ""}`,
      );
      setTelaLogin(null);
      toast.success(`Busca PAP concluída (${encontrados} encontrados, ${novos} novos).`);
      setBuscaParaExcel(buscaId);
    });
  }

  function confirmarDownloadExcelBusca() {
    const id = buscaParaExcel;
    if (!id) return;
    startDownloadExcel(async () => {
      const dl = await downloadExcelPapOnline(slug, id);
      setBuscaParaExcel(null);
      if (!dl.ok || !dl.arquivo_base64) {
        const msg = dl.erro || "Sem arquivo Excel.";
        setErro(msg);
        toast.error(msg);
        return;
      }
      baixarBase64(dl.arquivo_base64, dl.nome_arquivo || "Historico_PAP.xlsx");
      toast.success("Excel do PAP baixado.");
    });
  }

  function baixarExcel() {
    setErro("");
    startTransition(async () => {
      const dl = await downloadExcelPapOnline(slug, buscaIdAtual ?? undefined);
      if (!dl.ok || !dl.arquivo_base64) {
        const msg = dl.erro || "Sem arquivo. Faça uma busca PAP antes.";
        setErro(msg);
        toast.error(msg);
        return;
      }
      baixarBase64(dl.arquivo_base64, dl.nome_arquivo || "Historico_PAP.xlsx");
      setMensagem("Excel baixado.");
      toast.success("Excel do PAP baixado.");
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" tamanho="pequeno" disabled={pendente} onClick={rodarBusca}>
          {pendente ? "Buscando PAP…" : "Buscar do PAP"}
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          disabled={pendente}
          onClick={baixarExcel}
        >
          Excel PAP
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          aria-expanded={configAberto}
          onClick={() => setConfigAberto((v) => !v)}
        >
          Config PAP
        </Button>
      </div>

      {configAberto ? (
        <div className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Período</span>
            <select
              className={CLASSE_SELECT_FORM}
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
            >
              <option value="hoje">Hoje</option>
              <option value="ontem">Ontem</option>
              <option value="7dias">7 dias</option>
              <option value="personalizado">Personalizado</option>
            </select>
          </label>
          {periodo === "personalizado" ? (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">De</span>
                <Input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Até</span>
                <Input
                  type="date"
                  value={dataFim}
                  onChange={(e) => setDataFim(e.target.value)}
                />
              </label>
            </>
          ) : null}
        </div>
      ) : null}

      {mensagem ? (
        <p role="status" className="text-sm text-muted-foreground">
          {mensagem}
        </p>
      ) : null}
      {erro ? (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : null}
      {telaLogin ? (
        <div className="rounded-lg border border-border p-3">
          <p className="mb-2 text-sm">
            Aprove no celular o número desta tela. O sistema segue sozinho.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/jpeg;base64,${telaLogin}`}
            alt="Tela de aprovação do Microsoft Authenticator"
            className="max-h-80 w-full rounded-lg border object-contain"
          />
        </div>
      ) : null}

      <ModalConfirmacao
        aberto={buscaParaExcel !== null}
        onAbertoChange={(aberto) => {
          if (!aberto && !baixandoExcel) setBuscaParaExcel(null);
        }}
        titulo="Baixar Excel do período PAP"
        descricao="A sincronização foi concluída. Deseja baixar agora a planilha Excel no padrão PAP para o período consultado?"
        rotuloConfirmar="Baixar Excel"
        rotuloCancelar="Agora não"
        loading={baixandoExcel}
        onConfirmar={confirmarDownloadExcelBusca}
      />
    </div>
  );
}
