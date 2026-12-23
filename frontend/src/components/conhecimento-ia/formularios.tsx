"use client";

import { MoreHorizontal, Plus, Power, RefreshCw, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  acaoDocIa,
  acaoUrlIa,
  adicionarUrlIa,
  uploadDocIa,
  type EstadoConhecimento,
} from "@/lib/acoes-conhecimento-ia";

const INICIAL: EstadoConhecimento = {};
const FORM_UPLOAD_DOC = "form-upload-doc-ia";
const FORM_ADD_URL = "form-add-url-ia";

export function BotaoNovoConhecimento({
  slug,
  aba,
}: {
  slug: string;
  aba: "docs" | "urls";
}) {
  const [aberto, setAberto] = useState(false);

  const [estDoc, acaoDoc, pendDoc] = useActionState(
    async (prev: EstadoConhecimento, fd: FormData) => {
      const res = await uploadDocIa(prev, fd);
      if (res.ok) {
        toast.success("Documento enviado para a base da IA.");
        setAberto(false);
      } else if (res.erro) {
        toast.error(res.erro);
      }
      return res;
    },
    INICIAL,
  );

  const [estUrl, acaoUrl, pendUrl] = useActionState(
    async (prev: EstadoConhecimento, fd: FormData) => {
      const res = await adicionarUrlIa(prev, fd);
      if (res.ok) {
        toast.success("URL adicionada à base da IA.");
        setAberto(false);
      } else if (res.erro) {
        toast.error(res.erro);
      }
      return res;
    },
    INICIAL,
  );

  const ehDocs = aba === "docs";
  const pend = ehDocs ? pendDoc : pendUrl;

  return (
    <>
      <Button tamanho="pequeno" onClick={() => setAberto(true)}>
        <Plus aria-hidden="true" />
        {ehDocs ? "Enviar documento" : "Adicionar URL"}
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(v) => {
          if (!v && !pend) setAberto(false);
        }}
        titulo={ehDocs ? "Enviar documento para a IA" : "Adicionar URL à base da IA"}
        rotuloAcao={ehDocs ? "Enviar" : "Adicionar"}
        formId={ehDocs ? FORM_UPLOAD_DOC : FORM_ADD_URL}
        loading={pend}
      >
        {ehDocs ? (
          <form id={FORM_UPLOAD_DOC} action={acaoDoc} className="flex flex-col gap-3">
            <input type="hidden" name="slug" value={slug} />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Título (opcional)</span>
              <Input name="titulo" placeholder="Ex.: Manual de Planos 2026" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Arquivo (PDF, Excel ou PowerPoint)</span>
              <Input
                name="arquivo"
                type="file"
                accept=".pdf,.xls,.xlsx,.ppt,.pptx,.doc,.docx"
                required
              />
            </label>
            {estDoc.erro ? <p className="text-sm text-destructive">{estDoc.erro}</p> : null}
          </form>
        ) : (
          <form id={FORM_ADD_URL} action={acaoUrl} className="flex flex-col gap-3">
            <input type="hidden" name="slug" value={slug} />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Título (opcional)</span>
              <Input name="titulo" placeholder="Ex.: Central de Ajuda" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">URL do site</span>
              <Input name="url" type="url" placeholder="https://..." required />
            </label>
            {estUrl.erro ? <p className="text-sm text-destructive">{estUrl.erro}</p> : null}
          </form>
        )}
      </Drawer>
    </>
  );
}

function AcoesIa({
  slug,
  id,
  ativo,
  titulo,
  acaoRemota,
  prefixo,
}: {
  slug: string;
  id: string;
  ativo: boolean;
  titulo: string;
  acaoRemota: typeof acaoDocIa;
  prefixo: string;
}) {
  const [excluirAberto, setExcluirAberto] = useState(false);
  const [est, acao, pend] = useActionState(
    async (prev: EstadoConhecimento, fd: FormData) => {
      const tipoAcao = String(fd.get("acao") ?? "");
      const res = await acaoRemota(prev, fd);
      if (res.ok) {
        if (tipoAcao === "delete") {
          toast.success("Item excluído da base da IA.");
          setExcluirAberto(false);
        } else if (tipoAcao === "toggle") {
          toast.success(ativo ? "Item inativado." : "Item ativado.");
        } else {
          toast.success("Conteúdo reprocessado.");
        }
      } else if (res.erro) {
        toast.error(res.erro);
      }
      return res;
    },
    INICIAL,
  );

  const formToggle = `form-${prefixo}-toggle-${id}`;
  const formReproc = `form-${prefixo}-reproc-${id}`;
  const formExcluir = `form-${prefixo}-excluir-${id}`;

  return (
    <div className="flex justify-end">
      <form id={formToggle} action={acao} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="acao" value="toggle" />
      </form>
      <form id={formReproc} action={acao} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="acao" value="reprocessar" />
      </form>
      <form id={formExcluir} action={acao} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="acao" value="delete" />
      </form>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variante="discreto"
            tamanho="icone"
            disabled={pend}
            aria-label={`Ações para ${titulo}`}
            title="Ações"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            disabled={pend}
            onSelect={() => {
              const f = document.getElementById(formToggle) as HTMLFormElement | null;
              f?.requestSubmit();
            }}
          >
            <Power aria-hidden="true" />
            {ativo ? "Inativar" : "Ativar"}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pend}
            onSelect={() => {
              const f = document.getElementById(formReproc) as HTMLFormElement | null;
              f?.requestSubmit();
            }}
          >
            <RefreshCw aria-hidden="true" />
            Reprocessar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pend}
            className="text-destructive focus:text-destructive"
            onSelect={() => setExcluirAberto(true)}
          >
            <Trash2 aria-hidden="true" />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {est.erro ? <span className="sr-only">{est.erro}</span> : null}

      <ModalPadrao
        aberto={excluirAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pend) setExcluirAberto(false);
        }}
        titulo="Excluir item da base da IA"
        subtitulo={titulo}
        rotuloAcao="Excluir"
        varianteAcao="perigo"
        loading={pend}
        formId={formExcluir}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O item será removido permanentemente da base de conhecimento da IA.
        </p>
      </ModalPadrao>
    </div>
  );
}

export function AcoesDoc({
  slug,
  id,
  ativo,
  titulo,
}: {
  slug: string;
  id: string;
  ativo: boolean;
  titulo: string;
}) {
  return (
    <AcoesIa
      slug={slug}
      id={id}
      ativo={ativo}
      titulo={titulo}
      acaoRemota={acaoDocIa}
      prefixo="doc-ia"
    />
  );
}

export function AcoesUrl({
  slug,
  id,
  ativo,
  titulo,
}: {
  slug: string;
  id: string;
  ativo: boolean;
  titulo: string;
}) {
  return (
    <AcoesIa
      slug={slug}
      id={id}
      ativo={ativo}
      titulo={titulo}
      acaoRemota={acaoUrlIa}
      prefixo="url-ia"
    />
  );
}
