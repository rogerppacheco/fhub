"use client";

import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  HelpCircle,
  LoaderCircle,
  PhoneCall,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  downloadExcelPapOnline,
  iniciarBuscaPapOnline,
  sincronizarBuscaPapOnline,
  sincronizarLigacoesLote,
  sincronizarVendasPap,
  statusBuscaPapOnline,
} from "@/lib/acoes-auditoria";
import { ACAO_INICIAL, hojeIsoSaoPaulo } from "@/lib/auditoria-modelos";
import { cn } from "@/lib/utils";

type Props = { slug: string; statusAtual?: string };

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

export function BarraAcoesAuditoria({ slug, statusAtual = "" }: Props) {
  const router = useRouter();
  const [pendBuscaPap, startBuscaPap] = useTransition();
  const [estLote, acaoLote, pendLote] = useActionState(sincronizarLigacoesLote, ACAO_INICIAL);
  const [estPap, acaoPap, pendPap] = useActionState(sincronizarVendasPap, ACAO_INICIAL);

  const formPapRef = useRef<HTMLFormElement>(null);
  const formLoteRef = useRef<HTMLFormElement>(null);

  // Config PAP online
  const [periodoPap, setPeriodoPap] = useState("hoje");
  const [papDi, setPapDi] = useState(() => hojeIsoSaoPaulo());
  const [papDf, setPapDf] = useState(() => hojeIsoSaoPaulo());
  const [buscaIdAtual, setBuscaIdAtual] = useState<number | null>(null);
  const [modalConfigPap, setModalConfigPap] = useState(false);
  const [telaLoginPap, setTelaLoginPap] = useState<string | null>(null);
  const [msgPapOnline, setMsgPapOnline] = useState("");
  const [erroPapOnline, setErroPapOnline] = useState("");

  // Exportações por período
  const [modalExport, setModalExport] = useState<"sem-slot" | "ajuda-gc" | null>(null);
  const [di, setDi] = useState(() => hojeIsoSaoPaulo());
  const [df, setDf] = useState(() => hojeIsoSaoPaulo());

  // Controle de dispensa do banner (sem useEffect)
  const [dispensado, setDispensado] = useState<{
    pap: typeof estPap;
    lote: typeof estLote;
    msgOnline: string;
    erroOnline: string;
  } | null>(null);

  function rodarBuscaPap() {
    setErroPapOnline("");
    setMsgPapOnline("Iniciando busca PAP…");
    setTelaLoginPap(null);
    setDispensado(null);

    startBuscaPap(async () => {
      const form = new FormData();
      form.set("slug", slug);
      form.set("periodo", periodoPap);
      if (periodoPap === "personalizado") {
        form.set("data_inicio", papDi);
        form.set("data_fim", papDf);
      }
      const inicio = await iniciarBuscaPapOnline(ACAO_INICIAL, form);
      if (!inicio.ok || !inicio.buscaId) {
        setErroPapOnline(inicio.erro || "Falha ao iniciar busca no PAP.");
        setMsgPapOnline("");
        return;
      }
      const buscaId = inicio.buscaId;
      setBuscaIdAtual(buscaId);
      setMsgPapOnline(`Coletando PAP (#${buscaId})…`);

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
        const status = String(ultimo.status || "").toLowerCase();
        const em =
          Boolean(ultimo.em_andamento) ||
          status === "em_andamento" ||
          status === "pendente";
        const encontrados = ultimo.encontrados != null ? ` (${ultimo.encontrados})` : "";
        setMsgPapOnline(`Coletando PAP${encontrados}…`);
        if (!em) break;
      }

      if (!ultimo) {
        setErroPapOnline("Não foi possível obter o status da busca.");
        setMsgPapOnline("");
        return;
      }

      const statusFinal = String(ultimo.status || "").toLowerCase();
      if (statusFinal === "erro" || statusFinal === "error") {
        setErroPapOnline(String(ultimo.mensagem || "Busca no PAP falhou."));
        setMsgPapOnline("");
        return;
      }
      if (ultimo.em_andamento || statusFinal === "em_andamento" || statusFinal === "pendente") {
        setErroPapOnline("A busca ainda está em andamento. Tente novamente em alguns minutos.");
        setMsgPapOnline("");
        return;
      }

      setMsgPapOnline("Importando vendas…");
      const sync = await sincronizarBuscaPapOnline(slug, buscaId);
      if (!sync.ok) {
        setErroPapOnline(sync.erro || "Coleta OK, mas falhou ao criar vendas.");
        setMsgPapOnline("");
        return;
      }

      const encontrados = ultimo.encontrados ?? "?";
      const novos = ultimo.novos ?? "?";
      setMsgPapOnline(
        `Busca PAP concluída. Encontrados: ${encontrados}. Novos: ${novos}. ${sync.detalhe || ""}`,
      );
      setTelaLoginPap(null);
      router.refresh();
    });
  }

  function baixarExcelPap() {
    setErroPapOnline("");
    setDispensado(null);
    startBuscaPap(async () => {
      const dl = await downloadExcelPapOnline(slug, buscaIdAtual ?? undefined);
      if (!dl.ok || !dl.arquivo_base64) {
        setErroPapOnline(dl.erro || "Sem arquivo Excel. Faça uma busca PAP antes.");
        return;
      }
      baixarBase64(dl.arquivo_base64, dl.nome_arquivo || "Historico_PAP.xlsx");
      setMsgPapOnline("Excel PAP baixado.");
    });
  }

  function exportarListaExcel() {
    const params = new URLSearchParams({ tipo: "lista-excel" });
    if (statusAtual) params.set("status_tratamento_id", statusAtual);
    window.open(`/t/${slug}/auditoria/exportar?${params}`, "_blank");
  }

  function exportarPeriodo(tipo: "sem-slot" | "ajuda-gc") {
    if (!di || !df) return;
    const params = new URLSearchParams({
      tipo,
      data_inicio: di,
      data_fim: df,
    });
    if (tipo === "ajuda-gc") params.set("origem", "auditoria");
    window.open(`/t/${slug}/auditoria/exportar?${params}`, "_blank");
    setModalExport(null);
  }

  const executandoFerramenta = pendPap || pendLote;
  const erroAtual = erroPapOnline || estPap.erro || estLote.erro || "";
  const sucessoAtual =
    msgPapOnline ||
    (estPap.ok ? estPap.detalhe || "Sincronização de vendas PAP concluída." : "") ||
    (estLote.ok ? estLote.detalhe || "Sincronização de ligações solicitada." : "");

  const bannerOculto =
    dispensado !== null &&
    dispensado.pap === estPap &&
    dispensado.lote === estLote &&
    dispensado.msgOnline === msgPapOnline &&
    dispensado.erroOnline === erroPapOnline;

  return (
    <>
      {/* Forms montados fora do DropdownMenu para nunca perder submit ao fechar */}
      <div className="hidden" aria-hidden="true">
        <form ref={formPapRef} action={acaoPap}>
          <input type="hidden" name="slug" value={slug} />
        </form>
        <form ref={formLoteRef} action={acaoLote}>
          <input type="hidden" name="slug" value={slug} />
        </form>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          tamanho="pequeno"
          disabled={pendBuscaPap}
          onClick={rodarBuscaPap}
        >
          {pendBuscaPap ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="size-3.5" aria-hidden="true" />
          )}
          <span>{pendBuscaPap ? "Buscando PAP…" : "Buscar do PAP"}</span>
        </Button>

        <Button
          type="button"
          tamanho="icone"
          variante="contorno"
          title="Atualizar fila"
          aria-label="Atualizar fila"
          onClick={() => router.refresh()}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" tamanho="pequeno" variante="contorno">
              {executandoFerramenta ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              )}
              <span>Ferramentas</span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem disabled={pendBuscaPap} onSelect={baixarExcelPap}>
              <Download aria-hidden="true" />
              Excel PAP
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setModalConfigPap(true)}>
              <Settings2 aria-hidden="true" />
              Config PAP ({periodoPap})
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              disabled={pendPap}
              onSelect={() => formPapRef.current?.requestSubmit()}
            >
              <RefreshCw aria-hidden="true" />
              {pendPap ? "Sincronizando PAP…" : "Sync vendas PAP (cruzar fila)"}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={pendLote}
              onSelect={() => formLoteRef.current?.requestSubmit()}
            >
              <PhoneCall aria-hidden="true" />
              {pendLote ? "Sincronizando ligações…" : "Sync ligações (lote)"}
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem onSelect={exportarListaExcel}>
              <FileSpreadsheet aria-hidden="true" />
              Exportar lista Excel
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setModalExport("sem-slot")}>
              <FileSpreadsheet aria-hidden="true" />
              Relatório Sem SLOT
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setModalExport("ajuda-gc")}>
              <HelpCircle aria-hidden="true" />
              Export ajuda GC
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Banners flutuantes/compactos logo abaixo quando houver feedback */}
      {!bannerOculto && (erroAtual || sucessoAtual) ? (
        <div
          role={erroAtual ? "alert" : "status"}
          className={cn(
            "flex basis-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium",
            erroAtual
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-success/30 bg-success/10 text-foreground",
          )}
        >
          <span>{erroAtual || sucessoAtual}</span>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={() =>
              setDispensado({
                pap: estPap,
                lote: estLote,
                msgOnline: msgPapOnline,
                erroOnline: erroPapOnline,
              })
            }
            className="inline-flex size-5 shrink-0 items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Modal Config PAP */}
      <ModalPadrao
        aberto={modalConfigPap}
        onAbertoChange={setModalConfigPap}
        titulo="Configurar busca PAP"
        subtitulo="Defina o período que será coletado ao clicar em Buscar do PAP."
        rotuloAcao="Salvar e buscar agora"
        onAcao={() => {
          setModalConfigPap(false);
          rodarBuscaPap();
        }}
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Período</span>
            <select
              className={CLASSE_SELECT_FORM}
              value={periodoPap}
              onChange={(e) => setPeriodoPap(e.target.value)}
            >
              <option value="hoje">Hoje</option>
              <option value="ontem">Ontem</option>
              <option value="7dias">Últimos 7 dias</option>
              <option value="personalizado">Personalizado</option>
            </select>
          </label>
          {periodoPap === "personalizado" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">De</span>
                <Input type="date" value={papDi} onChange={(e) => setPapDi(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Até</span>
                <Input type="date" value={papDf} onChange={(e) => setPapDf(e.target.value)} />
              </label>
            </div>
          ) : null}
        </div>
      </ModalPadrao>

      {/* Modal Microsoft Authenticator do PAP */}
      <ModalPadrao
        aberto={Boolean(telaLoginPap)}
        onAbertoChange={(aberto) => {
          if (!aberto) setTelaLoginPap(null);
        }}
        titulo="Aprovação Microsoft Authenticator (PAP)"
        subtitulo="Aprove no celular o número desta tela. A coleta continua automaticamente."
        rotuloCancelar="Ocultar"
        rotuloAcao="Fechar"
        onAcao={() => setTelaLoginPap(null)}
      >
        {telaLoginPap ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={`data:image/jpeg;base64,${telaLoginPap}`}
            alt="Tela de aprovação do Microsoft Authenticator"
            className="max-h-96 w-full rounded-lg border border-border object-contain"
          />
        ) : null}
      </ModalPadrao>

      {/* Modal Export Sem SLOT / Ajuda GC */}
      <ModalPadrao
        aberto={modalExport !== null}
        onAbertoChange={(aberto) => {
          if (!aberto) setModalExport(null);
        }}
        titulo={modalExport === "ajuda-gc" ? "Export — Ajuda GC" : "Relatório — Sem SLOT"}
        subtitulo="Informe o período para baixar o Excel."
        rotuloAcao="Baixar Excel"
        acaoDesabilitada={!di || !df || modalExport === null}
        onAcao={() => {
          if (modalExport) exportarPeriodo(modalExport);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data início</span>
            <Input type="date" value={di} onChange={(e) => setDi(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data fim</span>
            <Input type="date" value={df} onChange={(e) => setDf(e.target.value)} />
          </label>
        </div>
      </ModalPadrao>
    </>
  );
}
