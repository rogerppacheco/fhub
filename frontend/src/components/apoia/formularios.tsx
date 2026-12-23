"use client";

import { Plus, Power, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campo";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import { excluirApoia, toggleApoia, uploadApoia, type EstadoApoia } from "@/lib/acoes-apoia";

const INICIAL: EstadoApoia = {};

export function BotaoEnviarApoia({ slug }: { slug: string }) {
  const [aberto, setAberto] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const [est, acao, pend] = useActionState(async (prev: EstadoApoia, form: FormData) => {
    const res = await uploadApoia(prev, form);
    if (res.ok) {
      toast.success(res.detalhe || "Arquivo enviado com sucesso.");
      formRef.current?.reset();
      setAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);

  const formId = "form-apoia-upload-drawer";

  return (
    <>
      <Button type="button" tamanho="pequeno" onClick={() => setAberto(true)}>
        <Plus className="size-4" aria-hidden="true" />
        Enviar arquivo
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(proximo) => {
          if (!proximo && !pend) setAberto(false);
        }}
        titulo="Enviar arquivo para o Apoia"
        subtitulo="Adicione manuais, apresentações ou documentos de apoio para a equipe."
        tamanho="sm"
        formId={formId}
        rotuloAcao="Enviar arquivo"
        loading={pend}
      >
        <form ref={formRef} id={formId} action={acao} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <Campo id="apoia-titulo" rotulo="Título" opcional>
            <Input id="apoia-titulo" name="titulo" placeholder="Ex.: Manual de Instalação" />
          </Campo>
          <Campo id="apoia-categoria" rotulo="Categoria" opcional>
            <Input id="apoia-categoria" name="categoria" placeholder="Ex.: Manuais, Scripts, Planos" />
          </Campo>
          <Campo id="apoia-arquivo" rotulo="Arquivo">
            <Input id="apoia-arquivo" name="arquivo" type="file" required />
          </Campo>
          {est.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {est.erro}
            </p>
          ) : null}
        </form>
      </Drawer>
    </>
  );
}

export function AcoesApoia({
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
  const [excluirAberto, setExcluirAberto] = useState(false);

  const [, acaoT, pendT] = useActionState(async (prev: EstadoApoia, form: FormData) => {
    const res = await toggleApoia(prev, form);
    if (res.ok) toast.success(res.detalhe || "Situação atualizada.");
    else if (res.erro) toast.error(res.erro);
    return res;
  }, INICIAL);

  const [, acaoE, pendE] = useActionState(async (prev: EstadoApoia, form: FormData) => {
    const res = await excluirApoia(prev, form);
    if (res.ok) {
      toast.success(res.detalhe || "Arquivo excluído.");
      setExcluirAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);

  const formExcluir = `form-apoia-excluir-${id}`;
  const rotuloToggle = ativo ? "Inativar" : "Ativar";

  return (
    <div className="flex items-center justify-end gap-1">
      <form action={acaoT}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button
          type="submit"
          tamanho="pequeno"
          variante="contorno"
          disabled={pendT}
          title={`${rotuloToggle} arquivo`}
        >
          <Power className="size-3.5" aria-hidden="true" />
          {pendT ? "Salvando…" : rotuloToggle}
        </Button>
      </form>

      <Button
        type="button"
        tamanho="pequeno"
        variante="perigo"
        disabled={pendE}
        title="Excluir arquivo"
        onClick={() => setExcluirAberto(true)}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
        Excluir
      </Button>

      <ModalConfirmacao
        aberto={excluirAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendE) setExcluirAberto(false);
        }}
        titulo="Excluir arquivo do Apoia"
        descricao={`Deseja excluir "${titulo}"? O arquivo será removido do repositório desta empresa.`}
        rotuloConfirmar="Excluir"
        variante="perigo"
        loading={pendE}
        formId={formExcluir}
      >
        <form id={formExcluir} action={acaoE} className="hidden">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
        </form>
      </ModalConfirmacao>
    </div>
  );
}
