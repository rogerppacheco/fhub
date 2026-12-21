"use client";

import { Plus, Shield, X } from "lucide-react";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  atualizarUsuarioEquipePlataforma,
  criarUsuarioEquipePlataforma,
} from "@/lib/acoes-platform";
import { formatarDataHoraBR, type PlatformTeamUser } from "@/lib/platform-modelos";

export function PainelEquipe({ equipe }: { equipe: PlatformTeamUser[] }) {
  const [pendente, iniciarTransicao] = useTransition();
  const [modalAberto, setModalAberto] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<{ username: string; senha: string } | null>(null);

  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"PLATFORM_ADMIN" | "PLATFORM_SUPPORT">("PLATFORM_SUPPORT");
  const [password, setPassword] = useState("");

  function criar(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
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
        setFeedback({ tipo: "erro", texto: res.erro });
        return;
      }
      setModalAberto(false);
      setUsername("");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setFeedback({ tipo: "ok", texto: res.mensagem || "Usuário criado." });
      if (res.senhaTemporaria) setSenhaGerada(res.senhaTemporaria);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Equipe Interna da Plataforma</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie administradores (PLATFORM_ADMIN) e analistas de suporte (PLATFORM_SUPPORT) do Control Plane.
          </p>
        </div>
        <Button type="button" onClick={() => setModalAberto(true)}>
          <Plus className="size-4" />
          Novo membro
        </Button>
      </div>

      {feedback ? (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-sm ${
            feedback.tipo === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.texto}
        </div>
      ) : null}

      {senhaGerada ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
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
            {equipe.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{m.nome}</div>
                  <div className="text-xs text-muted-foreground">
                    {m.username} {m.email ? `· ${m.email}` : ""}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge tom={m.platform_role === "PLATFORM_ADMIN" ? "marca" : "neutro"}>
                    <Shield className="size-3" />
                    {m.platform_role || "PLATFORM_ADMIN"}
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
                            m.platform_role === "PLATFORM_ADMIN"
                              ? "PLATFORM_SUPPORT"
                              : "PLATFORM_ADMIN";
                          const res = await atualizarUsuarioEquipePlataforma(m.id, {
                            platform_role: proximo,
                          });
                          setFeedback({
                            tipo: res.erro ? "erro" : "ok",
                            texto: res.erro || `Papel alterado para ${proximo}.`,
                          });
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
                            texto: res.erro || (m.is_active ? "Usuário desativado." : "Usuário ativado."),
                          });
                        })
                      }
                    >
                      {m.is_active ? "Desativar" : "Ativar"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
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
                onClick={() => setModalAberto(false)}
                className="rounded p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={criar} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Login (username)</label>
                <Input required value={username} onChange={(e) => setUsername(e.target.value)} />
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
                  <option value="PLATFORM_ADMIN">PLATFORM_ADMIN (Acesso total + Financeiro)</option>
                  <option value="PLATFORM_SUPPORT">PLATFORM_SUPPORT (Suporte + Impersonation)</option>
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
                <Button type="button" variante="contorno" onClick={() => setModalAberto(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={pendente}>
                  {pendente ? "Criando..." : "Criar usuário"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
