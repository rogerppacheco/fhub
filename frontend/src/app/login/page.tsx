import { Building2, ShieldCheck, Users } from "lucide-react";
import type { Metadata } from "next";

import { FhubLogo } from "@/components/fhub-logo";
import { FormularioLogin } from "@/components/formulario-login";
import { BotaoTemaRapido } from "@/components/seletor-tema";

export const metadata: Metadata = {
  title: "Entrar",
};

const DESTAQUES = [
  {
    icone: Building2,
    titulo: "Um espaço por empresa",
    texto: "Vendas, clientes e cadastros de cada empresa ficam separados dos das demais.",
  },
  {
    icone: Users,
    titulo: "Acesso por perfil",
    texto: "Cada pessoa da equipe enxerga e altera apenas o que o perfil dela permite.",
  },
  {
    icone: ShieldCheck,
    titulo: "Sessão protegida",
    texto: "As credenciais de acesso não ficam expostas ao navegador.",
  },
];

export default function PaginaDeLogin() {
  return (
    <main className="grid min-h-dvh flex-1 lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#0d0c22] text-white lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_-10%_-10%,rgba(99,102,241,0.45),transparent_60%),radial-gradient(50rem_36rem_at_110%_110%,rgba(124,58,237,0.42),transparent_60%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-size-[56px_56px] mask-[radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
        />

        <FhubLogo className="relative h-9 w-auto self-start" />

        <div className="relative max-w-lg">
          <h2 className="text-4xl leading-[1.12] font-semibold tracking-tight text-balance">
            A operação comercial da sua empresa em um só lugar.
          </h2>
          <ul className="mt-10 flex flex-col gap-6">
            {DESTAQUES.map(({ icone: Icone, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icone className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">{titulo}</p>
                  <p className="mt-1 text-sm leading-6 text-white/65">{texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-white/45">Fhub · Plataforma de gestão comercial</p>
      </section>

      <section className="relative flex items-center justify-center px-6 py-12">
        <div className="absolute top-4 right-4">
          <BotaoTemaRapido />
        </div>
        <div className="w-full max-w-sm">
          <FhubLogo className="mb-10 h-9 w-auto lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight">Entrar no Fhub</h1>
          <p className="mt-2 mb-8 text-[15px] leading-6 text-muted-foreground">
            Use o usuário e a senha fornecidos pela sua empresa.
          </p>
          <FormularioLogin />
          <p className="mt-8 text-[13px] leading-5 text-muted-foreground">
            Esqueceu a senha? Peça a redefinição a quem administra os acessos da sua empresa.
          </p>
        </div>
      </section>
    </main>
  );
}
