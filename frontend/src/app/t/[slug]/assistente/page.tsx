import type { Metadata } from "next";

import { PainelAssistente } from "@/components/assistente/painel-assistente";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = { title: "Assistente" };

type Parametros = Promise<{ slug: string }>;

export default async function PaginaAssistente({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  return <PainelAssistente slug={slug} />;
}
