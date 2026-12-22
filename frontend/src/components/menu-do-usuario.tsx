"use client";

import { ArrowLeftRight, ChevronDown, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { SeletorTemaSegmentado } from "@/components/seletor-tema";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { iniciais } from "@/lib/utils";

type MenuDoUsuarioProps = {
  nome: string;
  email: string;
  papel: string;
  /** Mostra o atalho para a escolha da empresa (quem opera em mais de uma). */
  podeTrocarDeEmpresa: boolean;
  /** Mostra o atalho para o Control Plane (`/platform`). */
  podeAcessarPlataforma?: boolean;
};

export function MenuDoUsuario({
  nome,
  email,
  papel,
  podeTrocarDeEmpresa,
  podeAcessarPlataforma = false,
}: MenuDoUsuarioProps) {
  const [saindo, setSaindo] = useState(false);
  const formularioDeSaida = useRef<HTMLFormElement>(null);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Menu de ${nome}`}
        className="flex h-control-compact items-center gap-2 rounded-full py-0.5 pr-2 pl-0.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 data-[state=open]:bg-muted"
      >
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-full bg-linear-to-br from-[#4f46e5] to-[#7c3aed] text-[11px] font-semibold text-white"
        >
          {iniciais(nome)}
        </span>
        <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{nome}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <p className="truncate text-sm font-medium">{nome}</p>
          {email ? <p className="truncate text-[13px] text-muted-foreground">{email}</p> : null}
          <p className="mt-1.5 text-xs font-medium text-accent-foreground">{papel}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {podeAcessarPlataforma ? (
          <DropdownMenuItem asChild>
            <Link href="/platform">
              <ShieldCheck aria-hidden="true" />
              Backoffice SaaS
            </Link>
          </DropdownMenuItem>
        ) : null}
        {podeTrocarDeEmpresa ? (
          <DropdownMenuItem asChild>
            <Link href="/empresas">
              <ArrowLeftRight aria-hidden="true" />
              Trocar de empresa
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/trocar-senha">
            <KeyRound aria-hidden="true" />
            Alterar senha
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <SeletorTemaSegmentado />
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={saindo}
          onSelect={(evento) => {
            // Mantém o menu aberto, com o item desabilitado, até a página trocar.
            evento.preventDefault();
            setSaindo(true);
            formularioDeSaida.current?.requestSubmit();
          }}
        >
          <LogOut aria-hidden="true" />
          {saindo ? "Saindo…" : "Sair"}
        </DropdownMenuItem>
      </DropdownMenuContent>

      {/* Envio comum do navegador (não uma navegação interna): a página de login
          chega como documento novo e nenhuma tela do usuário que saiu fica
          guardada no navegador. Fica fora do conteúdo do menu, que só existe
          enquanto está aberto. */}
      <form ref={formularioDeSaida} action="/sair" method="post" hidden />
    </DropdownMenu>
  );
}
