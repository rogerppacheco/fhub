import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type { MotivoDaFalha } from "./vendas-modelos";

export type VisaoGeralFinanceiro = {
  receita_realizada: number;
  receita_projetada: number;
  comissao_estimada: number;
  projecao_comissao: number;
  ticket_medio: number;
  margem_estimada: number;
  margem_percentual: number;
};

export type VisaoGeralTenant = {
  competencia: {
    ano: number;
    mes: number;
    data_inicio: string;
    data_fim: string;
    rotulo: string;
  };
  auditoria: {
    fila_tratamento: number;
    tratadas_mes: number;
    pendencias: number;
  };
  esteira: {
    em_aberto: number;
    pendentes: number;
    agendados: number;
    instalados_mes: number;
    cancelados_mes: number;
  };
  vendas: {
    registradas_mes: number;
    instaladas_mes: number;
    taxa_conversao: number;
  };
  exibir_financeiro: boolean;
  financeiro: VisaoGeralFinanceiro | null;
};

export type ResultadoVisaoGeral =
  | { ok: true; dados: VisaoGeralTenant }
  | { ok: false; motivo: MotivoDaFalha };

export async function obterVisaoGeralTenant(
  slug: string,
  opts: { ano?: number; mes?: number } = {},
): Promise<ResultadoVisaoGeral> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const params = new URLSearchParams();
  if (opts.ano) params.set("ano", String(opts.ano));
  if (opts.mes) params.set("mes", String(opts.mes));
  const q = params.toString();

  const resposta = await chamarApi<VisaoGeralTenant>(
    `/api/crm/visao-geral/${q ? `?${q}` : ""}`,
    { token, empresa: slug },
  );

  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }

  return { ok: true, dados: resposta.dados };
}
