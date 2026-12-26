"use client";

import {
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useRef,
  useState,
  useTransition,
  type DragEvent,
  type FormEvent,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  cancelarLogOsab,
  enviarImportacao,
  reverterLogOsab,
  type EstadoImportacao,
} from "@/lib/acoes-importacoes";
import { marcarUploadEmAndamento } from "@/lib/sessao-cliente";
import { cn } from "@/lib/utils";

const INICIAL: EstadoImportacao = {};
const FORM_UPLOAD_ID = "form-nova-importacao";

const CLASSE_SELECT_COMPACTO =
  "h-control-compact rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/25";

const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground";

export type OpcaoTipoImportacao = {
  valor: string;
  rotulo: string;
};

/** Botão primário `+ Nova importação` + `Drawer` lateral com dropzone em PT-BR. */
export function BotaoNovaImportacao({
  slug,
  tipoAtual,
  tipos,
}: {
  slug: string;
  tipoAtual: string;
  tipos: ReadonlyArray<OpcaoTipoImportacao>;
}) {
  const [aberto, setAberto] = useState(false);
  const [tipoDrawer, setTipoDrawer] = useState(tipoAtual);
  const [arquivoNome, setArquivoNome] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [, acao, pend] = useActionState(async (prev: EstadoImportacao, fd: FormData) => {
    marcarUploadEmAndamento(true);
    let res: EstadoImportacao;
    try {
      res = await enviarImportacao(prev, fd);
    } finally {
      marcarUploadEmAndamento(false);
    }
    if (res.ok) {
      toast.success(res.detalhe || "Importação enviada com sucesso.");
      setArquivoNome("");
      if (inputRef.current) inputRef.current.value = "";
      setAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);

  function abrir() {
    setTipoDrawer(tipoAtual);
    setArquivoNome("");
    setAberto(true);
  }

  function aoSoltar(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    if (inputRef.current) {
      const dt = new DataTransfer();
      dt.items.add(files[0]);
      inputRef.current.files = dt.files;
    }
    setArquivoNome(files[0].name);
  }

  const rotuloSelecionado =
    tipos.find((t) => t.valor === tipoDrawer)?.rotulo ?? tipoDrawer.toUpperCase();

  return (
    <>
      <Button type="button" tamanho="pequeno" onClick={abrir}>
        <Plus className="size-3.5" aria-hidden="true" />
        Nova importação
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(next) => {
          if (!next && !pend) setAberto(false);
        }}
        titulo={`Nova importação — ${rotuloSelecionado}`}
        subtitulo="Selecione o tipo de planilha e envie o arquivo (.xlsx, .xls, .csv ou .kml)."
        tamanho="md"
        rotuloAcao="Importar arquivo"
        formId={FORM_UPLOAD_ID}
        loading={pend}
      >
        <form id={FORM_UPLOAD_ID} action={acao} className="flex flex-col gap-4">
          <input type="hidden" name="slug" value={slug} />

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-foreground">Tipo de arquivo</span>
            <select
              name="tipo"
              value={tipoDrawer}
              onChange={(e) => setTipoDrawer(e.target.value)}
              className={CLASSE_SELECT_FORM}
            >
              {tipos.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">Arquivo</span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastando(true);
              }}
              onDragLeave={() => setArrastando(false)}
              onDrop={aoSoltar}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-7 text-center transition-colors",
                arrastando
                  ? "border-primary bg-primary/5"
                  : "border-border bg-muted/30 hover:border-foreground/40 hover:bg-muted/50",
              )}
            >
              {arquivoNome ? (
                <>
                  <FileSpreadsheet className="size-7 text-primary" aria-hidden="true" />
                  <p className="max-w-full truncate text-sm font-medium text-foreground">
                    {arquivoNome}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Clique ou arraste outro arquivo para substituir
                  </p>
                </>
              ) : (
                <>
                  <Upload className="size-7 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    Clique para escolher um arquivo ou arraste aqui
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Formatos aceitos: planilha Excel (.xlsx, .xls), CSV ou KML
                  </p>
                </>
              )}
              <input
                ref={inputRef}
                name="arquivo"
                type="file"
                required
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setArquivoNome(file ? file.name : "");
                }}
              />
            </div>
          </div>

          {tipoDrawer === "osab" ? (
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-foreground">
              <input
                type="checkbox"
                name="enviar_whatsapp"
                value="1"
                defaultChecked
                className="size-4 accent-primary"
              />
              Enviar resumo por WhatsApp ao concluir
            </label>
          ) : null}
        </form>
      </Drawer>
    </>
  );
}

/** Barra compacta de 1 linha sincronizando tipo, status e busca na URL. */
export function BarraFiltrosImportacoes({
  slug,
  aba,
  tipo,
  statusAtual,
  buscaAtual,
  total,
  tipos,
}: {
  slug: string;
  aba: "processos" | "validacoes";
  tipo: string;
  statusAtual: string;
  buscaAtual: string;
  total: number;
  tipos: ReadonlyArray<OpcaoTipoImportacao>;
}) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [buscaLocal, setBuscaLocal] = useState(buscaAtual);
  const [prevBusca, setPrevBusca] = useState(buscaAtual);

  if (buscaAtual !== prevBusca) {
    setPrevBusca(buscaAtual);
    setBuscaLocal(buscaAtual);
  }

  function navegar(opts: { tipo?: string; status?: string; q?: string }) {
    const sp = new URLSearchParams();
    if (aba === "validacoes") sp.set("aba", "validacoes");
    const proxTipo = opts.tipo ?? tipo;
    const proxStatus = opts.status !== undefined ? opts.status : statusAtual;
    const proxBusca = opts.q !== undefined ? opts.q : buscaAtual;
    if (proxTipo) sp.set("tipo", proxTipo);
    if (proxStatus) sp.set("status", proxStatus);
    if (proxBusca.trim()) sp.set("q", proxBusca.trim());
    startTransition(() => {
      router.push(`/t/${slug}/importacoes?${sp.toString()}`);
    });
  }

  function submeterBusca(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navegar({ q: buscaLocal });
  }

  const temFiltros = Boolean(statusAtual || buscaAtual);

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Tipo de importação"
          value={tipo}
          disabled={pendente}
          onChange={(e) => navegar({ tipo: e.target.value, status: "", q: "" })}
          className={CLASSE_SELECT_COMPACTO}
        >
          {tipos.map((t) => (
            <option key={t.valor} value={t.valor}>
              Tipo: {t.rotulo}
            </option>
          ))}
        </select>

        {aba === "processos" ? (
          <>
            <select
              aria-label="Status do log"
              value={statusAtual}
              disabled={pendente}
              onChange={(e) => navegar({ status: e.target.value })}
              className={CLASSE_SELECT_COMPACTO}
            >
              <option value="">Status: todos</option>
              <option value="SUCESSO">Sucesso</option>
              <option value="PROCESSANDO">Processando</option>
              <option value="PARCIAL">Parcial</option>
              <option value="ERRO">Erro</option>
              <option value="REVERTIDO">Revertido</option>
            </select>

            <form onSubmit={submeterBusca} className="flex items-center gap-1.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={buscaLocal}
                  onChange={(e) => setBuscaLocal(e.target.value)}
                  placeholder="Buscar arquivo…"
                  aria-label="Buscar arquivo no histórico"
                  className="h-control-compact w-48 pl-8 text-xs sm:w-56"
                />
              </div>
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendente}>
                Filtrar
              </Button>
            </form>

            {temFiltros ? (
              <Button
                type="button"
                tamanho="pequeno"
                variante="discreto"
                disabled={pendente}
                onClick={() => {
                  setBuscaLocal("");
                  navegar({ status: "", q: "" });
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
                Limpar
              </Button>
            ) : null}
          </>
        ) : null}
      </div>

      {aba === "processos" ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {total.toLocaleString("pt-BR")} {total === 1 ? "registro" : "registros"}
        </span>
      ) : null}
    </div>
  );
}

const STATUS_CANCELAVEIS = new Set(["PROCESSANDO", "EM_ANDAMENTO", "PENDENTE"]);
const STATUS_REVERTIVEIS = new Set(["SUCESSO", "PARCIAL"]);

/**
 * Ações contextuais para logs OSAB:
 * - `Cancelar` somente quando em andamento/pendente (`PROCESSANDO` / `EM_ANDAMENTO` / `PENDENTE`);
 * - `Reverter` somente quando elegível (`pode_reverter === true`, ou `SUCESSO`/`PARCIAL` quando o flag não vier).
 */
export function AcoesLogOsab({
  slug,
  id,
  status,
  podeReverter,
}: {
  slug: string;
  id: string;
  status: string;
  podeReverter?: boolean;
}) {
  const [pendC, startCancelar] = useTransition();
  const [pendR, startReverter] = useTransition();
  const [acaoAberta, setAcaoAberta] = useState<"cancelar" | "reverter" | null>(null);

  const st = status.trim().toUpperCase();
  const exibirCancelar = STATUS_CANCELAVEIS.has(st);
  const exibirReverter =
    podeReverter !== undefined ? Boolean(podeReverter) : STATUS_REVERTIVEIS.has(st);

  if (!exibirCancelar && !exibirReverter) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  function confirmarCancelar() {
    startCancelar(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("id", id);
      const res = await cancelarLogOsab(INICIAL, fd);
      setAcaoAberta(null);
      if (res.ok) toast.success("Importação OSAB cancelada.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  function confirmarReverter() {
    startReverter(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("id", id);
      const res = await reverterLogOsab(INICIAL, fd);
      setAcaoAberta(null);
      if (res.ok) toast.success("Importação OSAB revertida com sucesso.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  return (
    <div className="flex flex-wrap justify-end gap-1">
      {exibirCancelar ? (
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          disabled={pendC}
          onClick={() => setAcaoAberta("cancelar")}
        >
          <XCircle className="size-3.5" aria-hidden="true" />
          Cancelar
        </Button>
      ) : null}

      {exibirReverter ? (
        <Button
          type="button"
          tamanho="pequeno"
          variante="perigo"
          disabled={pendR}
          onClick={() => setAcaoAberta("reverter")}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reverter
        </Button>
      ) : null}

      <ModalConfirmacao
        aberto={acaoAberta === "cancelar"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendC) setAcaoAberta(null);
        }}
        titulo="Cancelar importação OSAB"
        descricao="O processamento em andamento deste arquivo OSAB será interrompido e marcado como erro."
        rotuloConfirmar="Cancelar importação"
        variante="perigo"
        loading={pendC}
        onConfirmar={confirmarCancelar}
      />

      <ModalConfirmacao
        aberto={acaoAberta === "reverter"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendR) setAcaoAberta(null);
        }}
        titulo="Reverter importação OSAB"
        descricao="As alterações de vendas gravadas por esta importação OSAB serão desfeitas para o estado anterior."
        rotuloConfirmar="Reverter importação"
        variante="perigo"
        loading={pendR}
        onConfirmar={confirmarReverter}
      />
    </div>
  );
}
