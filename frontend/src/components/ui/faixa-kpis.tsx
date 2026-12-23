import { cn } from "@/lib/utils";

export type TomKpi = "neutro" | "positivo" | "alerta" | "negativo" | "marca";

export type ItemKpi = {
  id: string;
  rotulo: string;
  valor: string | number;
  tom?: TomKpi;
};

const CLASSES_TOM: Record<TomKpi, string> = {
  neutro: "border-border bg-card text-muted-foreground",
  positivo: "border-success/30 bg-success/10 text-success",
  alerta: "border-warning/30 bg-warning/10 text-warning",
  negativo: "border-destructive/30 bg-destructive/10 text-destructive",
  marca: "border-primary/30 bg-primary/10 text-primary",
};

/**
 * Faixa horizontal compacta de indicadores tipados (PT-BR), substituindo grids
 * de KPI cards altos e dumps crus de `Object.entries` acima das tabelas.
 */
export function FaixaKpis({
  itens,
  className,
}: {
  itens: ItemKpi[];
  className?: string;
}) {
  if (itens.length === 0) return null;

  return (
    <dl className={cn("flex shrink-0 flex-wrap items-center gap-1.5 text-xs", className)}>
      {itens.map((item) => {
        const tom = item.tom ?? "neutro";
        return (
          <div
            key={item.id}
            className={cn(
              "inline-flex items-baseline gap-1.5 rounded-md border px-2 py-0.5 tabular-nums",
              CLASSES_TOM[tom],
            )}
          >
            <dt className="font-normal">{item.rotulo}:</dt>
            <dd className={cn("font-semibold", tom === "neutro" ? "text-foreground" : "")}>
              {item.valor}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
