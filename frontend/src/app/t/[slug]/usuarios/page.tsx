import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelDeUsuarios } from "@/components/usuarios/painel-de-usuarios";
import { listarGovernanca } from "@/lib/governanca-lista";
import { exigirEmpresa } from "@/lib/sessao";
import { listarUsuarios } from "@/lib/usuarios";

export const metadata: Metadata = {
  title: "Usuários",
};

type Parametros = PageProps<"/t/[slug]/usuarios">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, lista, perfis, grupos] = await Promise.all([
    exigirEmpresa(slug),
    listarUsuarios(slug),
    listarGovernanca<{ id: number; nome: string }>(slug, "/api/perfis/"),
    listarGovernanca<{ id: number; name: string }>(slug, "/api/grupos/"),
  ]);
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
        perfis={perfis.ok ? perfis.itens.map((p) => ({ id: p.id, nome: p.nome })) : []}
        supervisores={lista.itens.map((u) => ({
          id: u.id,
          nome: u.nome_completo?.trim() || `${u.first_name} ${u.last_name}`.trim() || u.username,
        }))}
        grupos={grupos.ok ? grupos.itens.map((g) => ({ id: g.id, nome: g.name })) : []}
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
