import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelDeUsuarios } from "@/components/usuarios/painel-de-usuarios";
import { exigirEmpresa } from "@/lib/sessao";
import { listarUsuarios } from "@/lib/usuarios";

export const metadata: Metadata = {
  title: "Usuários",
};

type Parametros = PageProps<"/t/[slug]/usuarios">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, lista] = await Promise.all([exigirEmpresa(slug), listarUsuarios(slug)]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Usuários</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Pessoas da equipe desta empresa. Quem administra pode criar e editar acessos.
        </p>
      </div>
      <PainelDeUsuarios
        slug={slug}
        itens={lista.itens}
        podeAlterar={sessao.usuario.administra_empresa}
      />
    </div>
  );
}

export default function PaginaDeUsuarios({ params }: PageProps<"/t/[slug]/usuarios">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
