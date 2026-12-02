import {
  BookOpen,
  Building2,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Filter,
  FolderUp,
  Gauge,
  Lock,
  MessageCircle,
  Shield,
  ShieldCheck,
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

import { SeloDaAssinatura } from "@/components/selo-da-assinatura";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { papelDoUsuario } from "@/lib/modelos";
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

const MODULOS: Modulo[] = [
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
  {
    icone: ClipboardCheck,
    titulo: "Qualidade",
    texto: "Painel FPD e tratamento de qualidade desta empresa.",
    caminho: "/qualidade",
  },
  {
    icone: MessageCircle,
    titulo: "Boas Vindas",
    texto: "Fila pós-instalação e respostas dos clientes.",
    caminho: "/boas-vindas",
  },
  {
    icone: Gauge,
    titulo: "Performance",
    texto: "Painel e disparos automáticos de performance.",
    caminho: "/performance",
  },
  {
    icone: UserCheck,
    titulo: "Controle de TTs",
    texto: "Marcação e crédito de TTs da operação.",
    caminho: "/controle-tts",
  },
  {
    icone: Wallet,
    titulo: "Bônus M10",
    texto: "Safras, contratos e FPD/M-10 desta empresa.",
    caminho: "/bonus-m10",
  },
  {
    icone: UserCheck,
    titulo: "Presença",
    texto: "Registros de presença e RH da equipe.",
    caminho: "/presenca",
  },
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
  {
    icone: Shield,
    titulo: "Governança",
    texto: "Contas PAP e administração da empresa.",
    caminho: "/governanca",
  },
  {
    icone: MessageCircle,
    titulo: "WhatsApp",
    texto: "Inbox de atendimento das conversas desta empresa.",
    caminho: "/whatsapp",
  },
  {
    icone: UserCog,
    titulo: "Usuários",
    texto: "Pessoas da equipe e o que cada perfil pode fazer.",
    caminho: "/usuarios",
  },
];

async function VisaoGeral({ params }: { params: Parametros }) {
  const { slug } = await params;
  const { sessao, empresa } = await exigirEmpresa(slug);
  const { usuario } = sessao;
  const primeiroNome = usuario.nome.split(" ")[0];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="text-sm text-muted-foreground">Olá, {primeiroNome}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance">{empresa.nome}</h1>
      </div>

      {empresa.acesso_liberado ? null : (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/8 p-5"
        >
          <Lock className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <p className="font-medium">A assinatura desta empresa não está ativa</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Os módulos ficam indisponíveis até a regularização. Fale com quem administra a conta
              da empresa.
            </p>
          </div>
        </div>
      )}

      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <dt className="flex items-center gap-2 text-sm text-muted-foreground">
            <CreditCard className="size-4" aria-hidden="true" />
            Assinatura
          </dt>
          <dd className="mt-3">
            <SeloDaAssinatura status={empresa.assinatura_status} />
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <dt className="flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Seu acesso
          </dt>
          <dd className="mt-3 font-medium">{papelDoUsuario(usuario)}</dd>
        </div>
      </dl>

      <section aria-labelledby="titulo-modulos">
        <h2 id="titulo-modulos" className="text-base font-semibold">
          Módulos
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Atalhos para o que a equipe usa no dia a dia nesta empresa.
        </p>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {MODULOS.map(({ icone: Icone, titulo, texto, caminho }) => {
            const disponivel = caminho !== undefined;
            const conteudo = (
              <>
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    disponivel
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icone className="size-5" aria-hidden="true" />
                </span>
                <span className="block min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{titulo}</span>
                    {disponivel ? null : <Badge>Em breve</Badge>}
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                    {texto}
                  </span>
                </span>
              </>
            );
            return (
              <li key={titulo}>
                {disponivel ? (
                  <Link
                    href={`/t/${slug}${caminho}`}
                    className="group flex h-full items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs outline-none transition-[border-color,box-shadow] hover:border-ring/50 hover:shadow-md focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
                  >
                    {conteudo}
                    <ChevronRight
                      className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                ) : (
                  <div className="flex h-full gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs">
                    {conteudo}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Carregando() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Carregando a empresa">
      <div>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="mt-2 h-8 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-28 rounded-2xl" />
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
