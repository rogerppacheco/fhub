import { Lock, ServerCrash, ShieldAlert } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import type { MotivoDaFalha } from "@/lib/cadastros-modelos";

const AVISOS = {
  assinatura: {
    icone: Lock,
    titulo: "A assinatura desta empresa não está ativa",
    texto:
      "Os cadastros ficam indisponíveis até a regularização. Fale com quem administra a conta da empresa.",
  },
  sem_permissao: {
    icone: ShieldAlert,
    titulo: "Você não tem acesso a este cadastro",
    texto: "Se precisar consultar ou alterar estes dados, peça acesso a quem administra a empresa.",
  },
  indisponivel: {
    icone: ServerCrash,
    titulo: "Não foi possível carregar o cadastro",
    texto: "O servidor não respondeu como esperado. Atualize a página em alguns instantes.",
  },
};

/** Mostrado no lugar da lista quando a API não a entrega. */
export function AvisoDeCadastro({ motivo }: { motivo: MotivoDaFalha }) {
  const { icone: Icone, titulo, texto } = AVISOS[motivo];
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-lg border border-border bg-card p-4"
    >
      <Icone className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div>
        <p className="font-medium">{titulo}</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{texto}</p>
      </div>
    </div>
  );
}

export function CarregandoCadastro() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Carregando o cadastro">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-control-compact w-full max-w-xs" />
        <Skeleton className="h-control-compact w-40" />
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}
