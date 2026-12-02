"use client";

import { useRouter } from "next/navigation";

import type { AbaComissao } from "@/lib/comissao-modelos";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

type Props = {
  slug: string;
  aba: AbaComissao;
  mes: number;
  ano: number;
};

export function FiltroPeriodoComissao({ slug, aba, mes, ano }: Props) {
  const router = useRouter();
  const anos = [ano - 1, ano, ano + 1].filter((a, i, arr) => arr.indexOf(a) === i);

  function navegar(novoMes: number, novoAno: number) {
    const params = new URLSearchParams({ mes: String(novoMes), ano: String(novoAno) });
    if (aba !== "folha") params.set("aba", aba);
    router.push(`/t/${slug}/comissao?${params}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 self-end rounded-xl border border-border bg-card p-2">
      <label className="sr-only" htmlFor="comissao-mes">
        Mês
      </label>
      <select
        id="comissao-mes"
        className="rounded-lg border-0 bg-muted px-3 py-1.5 text-sm"
        value={mes}
        onChange={(e) => navegar(Number(e.target.value), ano)}
      >
        {MESES.map((nome, i) => (
          <option key={nome} value={i + 1}>
            {nome}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="comissao-ano">
        Ano
      </label>
      <select
        id="comissao-ano"
        className="rounded-lg border-0 bg-muted px-3 py-1.5 text-sm"
        value={ano}
        onChange={(e) => navegar(mes, Number(e.target.value))}
      >
        {anos.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
    </div>
  );
}
