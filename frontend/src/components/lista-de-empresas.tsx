"use client";

import { ChevronRight, Lock, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { SeloDaAssinatura } from "@/components/selo-da-assinatura";
import { Input } from "@/components/ui/input";
import type { Empresa } from "@/lib/modelos";
import { iniciais } from "@/lib/utils";

/** A busca só aparece quando a lista deixa de caber em uma olhada. */
const MINIMO_PARA_BUSCA = 7;

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function ListaDeEmpresas({ empresas }: { empresas: Empresa[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const qUrl = searchParams.get("q") ?? "";
  const [busca, setBusca] = useState(qUrl);

  function atualizarBusca(valor: string) {
    setBusca(valor);
    const params = new URLSearchParams(searchParams.toString());
    if (valor.trim()) params.set("q", valor.trim());
    else params.delete("q");
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  const termo = normalizar(busca.trim());
  const visiveis = termo
    ? empresas.filter(
        (empresa) =>
          normalizar(empresa.nome).includes(termo) || empresa.slug.includes(termo),
      )
    : empresas;

  return (
    <div className="flex flex-col gap-6">
      {empresas.length >= MINIMO_PARA_BUSCA || Boolean(qUrl) ? (
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={busca}
            onChange={(evento) => atualizarBusca(evento.target.value)}
            placeholder="Buscar empresa"
            aria-label="Buscar empresa"
            className="pl-10"
          />
        </div>
      ) : null}

      {visiveis.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Nenhuma empresa encontrada para “{busca.trim()}”.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiveis.map((empresa) => (
            <li key={empresa.slug}>
              <Link
                href={`/t/${empresa.slug}`}
                className="group flex h-full items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs outline-none transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-ring/50 hover:shadow-md focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
              >
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-sm font-semibold text-accent-foreground"
                >
                  {iniciais(empresa.nome)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="truncate font-medium">{empresa.nome}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <SeloDaAssinatura status={empresa.assinatura_status} />
                    {empresa.acesso_liberado ? null : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Lock className="size-3" aria-hidden="true" />
                        Acesso bloqueado
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
