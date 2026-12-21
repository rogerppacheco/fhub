"use client";

import { AlertTriangle, Plus, Shield, UserCheck, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  atualizarUsuarioEquipePlataforma,
  criarUsuarioEquipePlataforma,
  promoverUsuarioEquipePlataforma,
} from "@/lib/acoes-platform";
import { formatarDataHoraBR, type PlatformTeamUser } from "@/lib/platform-modelos";

type AbaModal = "criar" | "promover";

export function PainelEquipe({
  equipe,
  erroCarregamento,
}: {
  equipe: PlatformTeamUser[];
  erroCarregamento?: string;
}) {
  const router = useRouter();
  const [pendente, iniciarTransicao] = useTransition();
  const [modalAberto, setModalAberto] = useState(false);
  const [abaModal, setAbaModal] = useState<AbaModal>("criar");
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<{ username: string; senha: string } | null>(null);

  // Estado da aba "Criar novo usuário"
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"PLATFORM_ADMIN" | "PLATFORM_SUPPORT">("PLATFORM_SUPPORT");
  const [password, setPassword] = useState("");

  // Estado da aba "Promover usuário existente"
  const [identificadorPromover, setIdentificadorPromover] = useState("");
  const [rolePromover, setRolePromover] = useState<"PLATFORM_ADMIN" | "PLATFORM_SUPPORT">(
    "PLATFORM_SUPPORT",
  );
  const [confirmouDesvinculo, setConfirmouDesvinculo] = useState(false);

  function abrirModal(aba: AbaModal = "criar") {
    setAbaModal(aba);
    setErroModal(null);
    setModalAberto(true);
  }

  function fecharModal() {
    setModalAberto(false);
    setErroModal(null);
  }

  function criar(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setErroModal(null);
    iniciarTransicao(async () => {
      const res = await criarUsuarioEquipePlataforma({
        username,
        email,
        first_name: firstName,
        last_name: lastName,
        platform_role: role,
        password: password || undefined,
      });
      if (res.erro) {
        setErroModal(res.erro);
        return;
      }
      fecharModal();
      setUsername("");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setFeedback({ tipo: "ok", texto: res.mensagem || "Usuário criado." });
      if (res.senhaTemporaria) setSenhaGerada(res.senhaTemporaria);
      router.refresh();
    });
  }

  function promover(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setErroModal(null);
    const valor = identificadorPromover.trim();
    if (!valor) {
      setErroModal("Informe o login (username) ou o e-mail do usuário.");
      return;
    }
    if (!confirmouDesvinculo) {
      setErroModal("Confirme a desvinculação da empresa atual antes de promover o usuário.");
      return;
    }
    const payload = valor.includes("@")
      ? { email: valor, platform_role: rolePromover, desvincular_empresa: true }
      : { username: valor, platform_role: rolePromover, desvincular_empresa: true };

    iniciarTransicao(async () => {
      const res = await promoverUsuarioEquipePlataforma(payload);
      if (res.erro) {
        setErroModal(res.erro);
        return;
      }
      fecharModal();
      setIdentificadorPromover("");
      setConfirmouDesvinculo(false);
      setFeedback({ tipo: "ok", texto: res.mensagem || "Usuário promovido com sucesso." });
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Equipe Interna da Plataforma</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie administradores (PLATFORM_ADMIN) e analistas de suporte (PLATFORM_SUPPORT) do
            Control Plane.
          </p>
        </div>
        <Button type="button" onClick={() => abrirModal("criar")}>
          <Plus className="size-4" />
          Novo membro
        </Button>
      </div>

      {erroCarregamento ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          {erroCarregamento}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
            feedback.tipo === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{feedback.texto}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {senhaGerada ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
          <p className="font-semibold">Credencial inicial gerada</p>
          <p className="mt-1 font-mono text-xs">
            Login: <strong>{senhaGerada.username}</strong> · Senha temporária:{" "}
            <strong>{senhaGerada.senha}</strong>
          </p>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Papel</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Último acesso</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {equipe.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nenhum membro interno encontrado na plataforma.
                </td>
              </tr>
            ) : (
              equipe.map((m) => {
                const papelEfetivo = m.platform_role || "PLATFORM_ADMIN";
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{m.nome}</div>
                      <div className="text-xs text-muted-foreground">
                        {m.username} {m.email ? `· ${m.email}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tom={papelEfetivo === "PLATFORM_ADMIN" ? "marca" : "neutro"}>
                        <Shield className="size-3" />
                        {papelEfetivo}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tom={m.is_active ? "positivo" : "negativo"}>
                        {m.is_active ? "Ativo" : "Inativo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatarDataHoraBR(m.last_login)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          variante="contorno"
                          tamanho="pequeno"
                          disabled={pendente}
                          onClick={() =>
                            iniciarTransicao(async () => {
                              const proximo =
                                papelEfetivo === "PLATFORM_ADMIN"
                                  ? "PLATFORM_SUPPORT"
                                  : "PLATFORM_ADMIN";
                              const res = await atualizarUsuarioEquipePlataforma(m.id, {
                                platform_role: proximo,
                              });
                              setFeedback({
                                tipo: res.erro ? "erro" : "ok",
                                texto: res.erro || `Papel alterado para ${proximo}.`,
                              });
                              if (!res.erro) router.refresh();
                            })
                          }
                        >
                          Alternar papel
                        </Button>
                        <Button
                          type="button"
                          variante={m.is_active ? "perigo" : "contorno"}
                          tamanho="pequeno"
                          disabled={pendente}
                          onClick={() =>
                            iniciarTransicao(async () => {
                              const res = await atualizarUsuarioEquipePlataforma(m.id, {
                                is_active: !m.is_active,
                              });
                              setFeedback({
                                tipo: res.erro ? "erro" : "ok",
                                texto:
                                  res.erro ||
                                  (m.is_active ? "Usuário desativado." : "Usuário ativado."),
                              });
                              if (!res.erro) router.refresh();
                            })
                          }
                        >
                          {m.is_active ? "Desativar" : "Ativar"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalAberto ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Novo membro da plataforma</h2>
              <button
                type="button"
                onClick={fecharModal}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => {
                  setAbaModal("criar");
                  setErroModal(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  abaModal === "criar"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserPlus className="size-3.5" />
                Criar novo usuário
              </button>
              <button
                type="button"
                onClick={() => {
                  setAbaModal("promover");
                  setErroModal(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  abaModal === "promover"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserCheck className="size-3.5" />
                Promover existente
              </button>
            </div>

            {erroModal ? (
              <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {erroModal}
              </div>
            ) : null}

            {abaModal === "criar" ? (
              <form onSubmit={criar} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Login (username)</label>
                  <Input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Nome</label>
                    <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Sobrenome</label>
                    <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">E-mail</label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Papel na Plataforma</label>
                  <select
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "PLATFORM_ADMIN" | "PLATFORM_SUPPORT")
                    }
                    className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
                  >
                    <option value="PLATFORM_ADMIN">
                      PLATFORM_ADMIN (Acesso total + Financeiro)
                    </option>
                    <option value="PLATFORM_SUPPORT">
                      PLATFORM_SUPPORT (Suporte + Impersonation)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Senha (deixe vazio para gerar temporária)
                  </label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Opcional — mín. 8 caracteres"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variante="contorno" onClick={fecharModal}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={pendente}>
                    {pendente ? "Criando..." : "Criar usuário"}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={promover} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Login (username) ou e-mail do usuário existente
                  </label>
                  <Input
                    required
                    value={identificadorPromover}
                    onChange={(e) => setIdentificadorPromover(e.target.value)}
                    placeholder="ex.: joao.silva ou joao@empresa.com.br"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Papel na Plataforma</label>
                  <select
                    value={rolePromover}
                    onChange={(e) =>
                      setRolePromover(e.target.value as "PLATFORM_ADMIN" | "PLATFORM_SUPPORT")
                    }
                    className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
                  >
                    <option value="PLATFORM_ADMIN">
                      PLATFORM_ADMIN (Acesso total + Financeiro)
                    </option>
                    <option value="PLATFORM_SUPPORT">
                      PLATFORM_SUPPORT (Suporte + Impersonation)
                    </option>
                  </select>
                </div>

                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                    <p>
                      Para preservar o isolamento multi-tenant, o usuário promovido será{" "}
                      <strong>desvinculado da empresa atual</strong> e passará a operar
                      exclusivamente na equipe interna da plataforma. Esta ação é registrada no log
                      de auditoria.
                    </p>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={confirmouDesvinculo}
                    onChange={(e) => setConfirmouDesvinculo(e.target.checked)}
                    className="mt-0.5 size-4 rounded border-border"
                  />
                  <span>
                    Confirmo que o usuário será desvinculado da empresa atual para atuar no Control
                    Plane.
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variante="contorno" onClick={fecharModal}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={pendente || !confirmouDesvinculo}>
                    {pendente ? "Promovendo..." : "Promover usuário"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
