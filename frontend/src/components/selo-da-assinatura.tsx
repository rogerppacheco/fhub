import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { nomeDoStatus } from "@/lib/modelos";

const TONS: Record<string, TomDoSelo> = {
  active: "positivo",
  trial: "marca",
  pending_payment: "alerta",
  past_due: "alerta",
  canceled: "negativo",
};

/** Status da assinatura da empresa, com a cor do que ele significa para o acesso. */
export function SeloDaAssinatura({ status }: { status: string | null }) {
  const tom = status === null ? "negativo" : (TONS[status] ?? "neutro");
  return (
    <Badge tom={tom}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {nomeDoStatus(status)}
    </Badge>
  );
}
