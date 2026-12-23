"use client";

import { ExternalLink, Link2, MoreHorizontal, Play, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  criarCdoi,
  gerarLinkPrevenda,
  iniciarVtop,
  type EstadoVertical,
} from "@/lib/acoes-vertical";

const INICIAL: EstadoVertical = {};

const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm text-foreground";

export function BotaoNovaCdoiDrawer({
  slug,
  abertoInicial = false,
}: {
  slug: string;
  abertoInicial?: boolean;
}) {
  const [aberto, setAberto] = useState(abertoInicial);
  const [est, acao, pend] = useActionState(
    async (prev: EstadoVertical, fd: FormData) => {
      const r = await criarCdoi(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe || "Solicitação CDOI criada.");
        setAberto(false);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );

  return (
    <>
      <Button tamanho="pequeno" onClick={() => setAberto(true)}>
        <Plus aria-hidden="true" />
        Nova solicitação
      </Button>

      <Drawer
        aberto={aberto}
        onAbertoChange={(v) => {
          if (!v && !pend) setAberto(false);
        }}
        titulo="Nova solicitação CDOI"
        subtitulo="Cadastre um condomínio para acionamento vertical."
        tamanho="md"
        rotuloAcao="Criar solicitação"
        formId="form-nova-cdoi"
        loading={pend}
      >
        <form id="form-nova-cdoi" action={acao} className="grid gap-2.5 sm:grid-cols-2">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-medium">Nome do condomínio</span>
            <Input name="nome_condominio" placeholder="Ex.: Residencial Paulista" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Nome do síndico</span>
            <Input name="nome_sindico" placeholder="Síndico" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Contato síndico</span>
            <Input name="contato_sindico" placeholder="Telefone / WhatsApp" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">CEP</span>
            <Input name="cep" placeholder="00000-000" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Infraestrutura</span>
            <select name="infraestrutura_tipo" className={CLASSE_SELECT} defaultValue="FTTH">
              <option value="FTTH">FTTH</option>
              <option value="HFC">HFC</option>
              <option value="OUTRO">Outro</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-medium">Logradouro</span>
            <Input name="logradouro" placeholder="Rua / Avenida" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Número</span>
            <Input name="numero" placeholder="Nº" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Bairro</span>
            <Input name="bairro" placeholder="Bairro" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Cidade</span>
            <Input name="cidade" placeholder="Cidade" required />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">UF</span>
            <Input name="uf" placeholder="PR" maxLength={2} required />
          </label>
          <label className="flex flex-col gap-1 text-xs sm:col-span-2">
            <span className="font-medium">Observações</span>
            <Input name="observacoes" placeholder="Opcional" />
          </label>
          {est.erro ? (
            <p className="text-sm text-destructive sm:col-span-2">{est.erro}</p>
          ) : null}
        </form>
      </Drawer>
    </>
  );
}

export function AcoesCdoi({ slug, id, nome }: { slug: string; id: string; nome?: string }) {
  const [acaoAberta, setAcaoAberta] = useState<"vtop" | "prevenda" | null>(null);
  const [linkGerado, setLinkGerado] = useState<string | null>(null);

  const [, acaoV, pendV] = useActionState(
    async (prev: EstadoVertical, fd: FormData) => {
      const r = await iniciarVtop(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe || "VTOP iniciado.");
        setAcaoAberta(null);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );

  const [, acaoL, pendL] = useActionState(
    async (prev: EstadoVertical, fd: FormData) => {
      const r = await gerarLinkPrevenda(prev, fd);
      if (r.ok) {
        toast.success("Link de pré-venda gerado.");
        if (r.link) setLinkGerado(r.link);
        setAcaoAberta(null);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );

  const formVtop = `form-cdoi-vtop-${id}`;
  const formPrevenda = `form-cdoi-prevenda-${id}`;

  return (
    <div className="flex items-center justify-end gap-1">
      <form id={formVtop} action={acaoV} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
      </form>
      <form id={formPrevenda} action={acaoL} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
      </form>

      {linkGerado ? (
        <a
          href={linkGerado}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-control-compact items-center gap-1 rounded-md border border-border px-2 text-xs text-primary hover:underline"
          title={linkGerado}
        >
          <ExternalLink className="size-3" aria-hidden="true" />
          Link
        </a>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            tamanho="icone"
            variante="discreto"
            aria-label={`Ações para ${nome || `CDOI #${id}`}`}
            disabled={pendV || pendL}
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setAcaoAberta("vtop")}>
            <Play aria-hidden="true" />
            Iniciar VTOP
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAcaoAberta("prevenda")}>
            <Link2 aria-hidden="true" />
            Gerar link de pré-venda
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ModalPadrao
        aberto={acaoAberta === "vtop"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendV) setAcaoAberta(null);
        }}
        titulo="Iniciar VTOP"
        subtitulo={nome}
        rotuloAcao="Iniciar VTOP"
        loading={pendV}
        formId={formVtop}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          A solicitação CDOI será encaminhada para o fluxo VTOP.
        </p>
      </ModalPadrao>

      <ModalPadrao
        aberto={acaoAberta === "prevenda"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendL) setAcaoAberta(null);
        }}
        titulo="Gerar link de pré-venda"
        subtitulo={nome}
        rotuloAcao="Gerar link"
        loading={pendL}
        formId={formPrevenda}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O link público de pré-venda desta solicitação CDOI será gerado.
        </p>
      </ModalPadrao>
    </div>
  );
}
