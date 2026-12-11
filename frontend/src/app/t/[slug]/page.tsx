import {
  BookOpen,
  Building2,
  ClipboardCheck,
  Filter,
  FolderUp,
  Gauge,
  Lock,
  MessageCircle,
  Settings2,
  ShoppingCart,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { nomeDoStatus, papelDoUsuario } from "@/lib/modelos";
import { exigirEmpresa } from "@/lib/sessao";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Visão geral",
};

type Parametros = PageProps<"/t/[slug]">["params"];

type Modulo = {
  icone: LucideIcon;
  titulo: string;
  texto: string;
  /** Caminho da tela dentro da empresa; sem ele, o módulo ainda não tem tela. */
  caminho?: string;
};

type GrupoDeModulos = {
  id: string;
  rotulo: string;
  modulos: Modulo[];
};

const TONS_DA_ASSINATURA: Record<string, TomDoSelo> = {
  active: "positivo",
  trial: "marca",
  pending_payment: "alerta",
  past_due: "alerta",
  canceled: "negativo",
};

/** Mesma ordem e agrupamento da Sidebar. */
const GRUPOS: GrupoDeModulos[] = [
  {
    id: "comercial",
    rotulo: "Comercial",
    modulos: [
      {
        icone: BookOpen,
        titulo: "Cadastros",
        texto: "Operadoras, planos, formas de pagamento e status usados nas vendas.",
        caminho: "/cadastros",
      },
      {
        icone: Users,
        titulo: "Clientes",
        texto: "Base de clientes atendidos pela equipe.",
        caminho: "/clientes",
      },
      {
        icone: ShoppingCart,
        titulo: "Vendas",
        texto: "Cadastro e acompanhamento das vendas da empresa.",
        caminho: "/vendas",
      },
      {
        icone: Filter,
        titulo: "Funil",
        texto: "Histórico PAP e mailings desta empresa.",
        caminho: "/funil",
      },
      {
        icone: Wallet,
        titulo: "Comissão",
        texto: "Folha e regras de comissionamento da empresa.",
        caminho: "/comissao",
      },
    ],
  },
  {
    id: "operacao",
    rotulo: "Operação",
    modulos: [
      {
        icone: Workflow,
        titulo: "Esteira",
        texto: "Pedidos em aberto: pendências, agendamentos e status operacional.",
        caminho: "/esteira",
      },
      {
        icone: ClipboardCheck,
        titulo: "Auditoria",
        texto: "Fila de tratamento, inclusão, ligações e tempo desta empresa.",
        caminho: "/auditoria",
      },
      {
        icone: ClipboardCheck,
        titulo: "Qualidade",
        texto: "Painel FPD e tratamento de qualidade desta empresa.",
        caminho: "/qualidade",
      },
      {
        icone: Wallet,
        titulo: "Bônus M10",
        texto: "Safras, contratos e FPD/M-10 desta empresa.",
        caminho: "/bonus-m10",
      },
      {
        icone: MessageCircle,
        titulo: "Boas Vindas",
        texto: "Fila pós-instalação e respostas dos clientes.",
        caminho: "/boas-vindas",
      },
      {
        icone: Workflow,
        titulo: "Antecipar Inst.",
        texto: "Solicitações de antecipação de instalação.",
        caminho: "/antecipar-instalacao",
      },
      {
        icone: UserCheck,
        titulo: "Controle de TTs",
        texto: "Marcação e crédito de TTs da operação.",
        caminho: "/controle-tts",
      },
      {
        icone: Gauge,
        titulo: "Performance",
        texto: "Painel e disparos automáticos de performance.",
        caminho: "/performance",
      },
    ],
  },
  {
    id: "equipe",
    rotulo: "Equipe",
    modulos: [
      {
        icone: UserCheck,
        titulo: "Presença",
        texto: "Registros de presença e RH da equipe.",
        caminho: "/presenca",
      },
    ],
  },
  {
    id: "dados",
    rotulo: "Dados",
    modulos: [
      {
        icone: FolderUp,
        titulo: "Importações",
        texto: "OSAB, churn e demais bases importadas.",
        caminho: "/importacoes",
      },
      {
        icone: Building2,
        titulo: "Vertical",
        texto: "Solicitações CDOI e fluxo Vertical.",
        caminho: "/vertical",
      },
    ],
  },
  {
    id: "conteudo",
    rotulo: "Conteúdo",
    modulos: [
      {
        icone: BookOpen,
        titulo: "Apoia",
        texto: "Repositório de arquivos da empresa.",
        caminho: "/apoia",
      },
      {
        icone: BookOpen,
        titulo: "Conhecimento IA",
        texto: "Documentos que alimentam a IA do bot.",
        caminho: "/conhecimento-ia",
      },
      {
        icone: MessageCircle,
        titulo: "Informa",
        texto: "Comunicados WhatsApp programados.",
        caminho: "/informa",
      },
    ],
  },
  {
    id: "canais",
    rotulo: "Canais",
    modulos: [
      {
        icone: MessageCircle,
        titulo: "WhatsApp",
        texto: "Inbox de atendimento das conversas desta empresa.",
        caminho: "/whatsapp",
      },
    ],
  },
  {
    id: "administracao",
    rotulo: "Administração",
    modulos: [
      {
        icone: Settings2,
        titulo: "Governança",
        texto: "Contas PAP e administração da empresa.",
        caminho: "/governanca",
      },
      {
        icone: UserCog,
        titulo: "Usuários",
        texto: "Pessoas da equipe e o que cada perfil pode fazer.",
        caminho: "/usuarios",
      },
    ],
  },
];

function tomDaAssinatura(status: string | null): TomDoSelo {
  if (status === null) return "negativo";
  return TONS_DA_ASSINATURA[status] ?? "neutro";
}

function CartaoDoModulo({
  modulo,
  slug,
}: {
  modulo: Modulo;
  slug: string;
}) {
  const { icone: Icone, titulo, texto, caminho } = modulo;
  const disponivel = caminho !== undefined;
  const conteudo = (
    <>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md",
          disponivel ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        <Icone className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium">{titulo}</span>
          {disponivel ? null : <Badge>Em breve</Badge>}
        </span>
        <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{texto}</span>
      </span>
    </>
  );

  if (!disponivel) {
    return (
      <div className="flex h-full items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-card p-3.5">
        {conteudo}
      </div>
    );
  }

  return (
    <Link
      href={`/t/${slug}${caminho}`}
      className="group flex h-full items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-card p-3.5 outline-none transition-colors hover:border-primary/35 hover:bg-muted/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
    >
      {conteudo}
    </Link>
  );
}

async function VisaoGeral({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  const { usuario } = sessao;
  const primeiroNome = usuario.nome.split(" ")[0];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-xs text-muted-foreground">Olá, {primeiroNome}</p>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="truncate text-lg font-semibold tracking-tight">{empresa.nome}</h1>
          <Badge tom={tomDaAssinatura(empresa.assinatura_status)}>
            Assinatura: {nomeDoStatus(empresa.assinatura_status)}
          </Badge>
          <Badge>{papelDoUsuario(usuario)}</Badge>
        </div>
      </div>

      {empresa.acesso_liberado ? null : (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">A assinatura desta empresa não está ativa</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              Os módulos ficam indisponíveis até a regularização. Fale com quem administra a conta
              da empresa.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-5">
        {GRUPOS.map((grupo) => (
          <section key={grupo.id} aria-labelledby={`titulo-${grupo.id}`}>
            <h2
              id={`titulo-${grupo.id}`}
              className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              {grupo.rotulo}
            </h2>
            <ul className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {grupo.modulos.map((modulo) => (
                <li key={modulo.titulo} className="h-full">
                  <CartaoDoModulo modulo={modulo} slug={slug} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Carregando() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Carregando a empresa">
      <div>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-2 h-6 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
          <Skeleton key={item} className="h-16 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function PaginaDaEmpresa({ params }: PageProps<"/t/[slug]">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoGeral params={params} />
    </Suspense>
  );
}
