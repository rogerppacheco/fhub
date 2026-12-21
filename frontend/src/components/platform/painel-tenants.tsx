"use client";

import {
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldAlert,
  Unlock,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState, useTransition } from "react";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  alterarStatusTenantPlataforma,
  atualizarTenantPlataforma,
  criarTenantPlataforma,
  desbloquearUsuarioTenant,
  iniciarImpersonation,
  listarUsuariosDoTenant,
  resetarSenhaUsuarioTenant,
} from "@/lib/acoes-platform";
import { nomeDoStatus, type PlatformRole } from "@/lib/modelos";
import {
  STATUS_ASSINATURA_OPCOES,
  STATUS_TENANT_OPCOES,
  formatarMoedaBRL,
  type PlatformClientUser,
  type PlatformPlan,
  type PlatformTenant,
} from "@/lib/platform-modelos";
import { sugerirSlug } from "@/lib/plataforma-modelos";

function tomStatus(status: string | null | undefined): TomDoSelo {
  const s = (status || "").toUpperCase();
  if (s === "ACTIVE") return "positivo";
  if (s === "TRIAL") return "marca";
  if (s === "PAST_DUE") return "alerta";
  if (s === "SUSPENDED" || s === "CANCELED" || s === "PENDING_PAYMENT") return "negativo";
  return "neutro";
}

export function PainelTenants({
  tenants,
  planos,
  papel,
}: {
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
  papel: PlatformRole;
}) {
  const ehAdmin = papel === "PLATFORM_ADMIN";
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [pendente, iniciarTransicao] = useTransition();
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [credencialGerada, setCredencialGerada] = useState<{
    titulo: string;
    username: string;
    senha: string;
  } | null>(null);

  // Modal Criar/Editar Empresa
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<PlatformTenant | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCnpj, setFormCnpj] = useState("");
  const [formStatus, setFormStatus] = useState("active");
  const [formPlano, setFormPlano] = useState<string>("");
  const [formCarencia, setFormCarencia] = useState("0");

  // Modal Suporte (Usuários do Tenant)
  const [suporteTenant, setSuporteTenant] = useState<PlatformTenant | null>(null);
  const [usuariosTenant, setUsuariosTenant] = useState<PlatformClientUser[]>([]);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFiltro && t.status.toUpperCase() !== statusFiltro) return false;
      if (!q) return true;
      return (
        t.nome.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.cnpj || "").toLowerCase().includes(q)
      );
    });
  }, [tenants, busca, statusFiltro]);

  function abrirCriacao() {
    setEditando(null);
    setFormNome("");
    setFormSlug("");
    setFormCnpj("");
    setFormStatus("trial");
    setFormPlano(planos[0] ? String(planos[0].id) : "");
    setFormCarencia("5");
    setModalAberto(true);
  }

  function abrirEdicao(t: PlatformTenant) {
    setEditando(t);
    setFormNome(t.nome);
    setFormSlug(t.slug);
    setFormCnpj(t.cnpj || "");
    setFormStatus(t.assinatura?.status || "active");
    setFormPlano(t.assinatura?.plano ? String(t.assinatura.plano) : "");
    setFormCarencia(String(t.assinatura?.dias_carencia ?? 0));
    setModalAberto(true);
  }

  function salvarModal(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    iniciarTransicao(async () => {
      if (!editando) {
        const res = await criarTenantPlataforma({
          nome: formNome,
          slug: formSlug,
          cnpj: formCnpj,
          assinatura_status: formStatus,
          assinatura_plano: formPlano ? Number(formPlano) : undefined,
          dias_carencia: Number(formCarencia) || 0,
        });
        if (res.erro) {
          setFeedback({ tipo: "erro", texto: res.erro });
          return;
        }
        setModalAberto(false);
        setFeedback({ tipo: "ok", texto: res.mensagem || "Empresa criada." });
        if (res.acessoInicial) {
          setCredencialGerada({
            titulo: `Acesso inicial do gestor (${formNome})`,
            username: res.acessoInicial.username,
            senha: res.acessoInicial.senha,
          });
        }
      } else {
        const res = await atualizarTenantPlataforma(editando.slug, {
          nome: formNome,
          cnpj: formCnpj,
          assinatura_status: formStatus,
          assinatura_plano: formPlano ? Number(formPlano) : undefined,
          dias_carencia: Number(formCarencia) || 0,
        });
        if (res.erro) {
          setFeedback({ tipo: "erro", texto: res.erro });
          return;
        }
        setModalAberto(false);
        setFeedback({ tipo: "ok", texto: res.mensagem || "Empresa atualizada." });
      }
    });
  }

  function abrirSuporteUsuarios(t: PlatformTenant) {
    setSuporteTenant(t);
    setUsuariosTenant([]);
    setCarregandoUsuarios(true);
    iniciarTransicao(async () => {
      const res = await listarUsuariosDoTenant(t.slug);
      setCarregandoUsuarios(false);
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        return;
      }
      setUsuariosTenant(res.usuarios || []);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Empresas (Tenants)</h1>
          <p className="text-sm text-muted-foreground">
            {ehAdmin
              ? "Gerencie clientes SaaS, planos, status operacional e acesso assistido."
              : "Visualize tenants, preste suporte aos usuários e inicie Acesso Assistido."}
          </p>
        </div>
        {ehAdmin ? (
          <Button type="button" onClick={abrirCriacao}>
            <Plus className="size-4" />
            Nova empresa
          </Button>
        ) : null}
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

      {credencialGerada ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{credencialGerada.titulo}</p>
              <p className="mt-1 text-muted-foreground">
                Anote agora: a senha temporária é exibida uma única vez e exige troca no primeiro login.
              </p>
              <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs">
                <span>
                  Usuário: <strong>{credencialGerada.username}</strong>
                </span>
                <span>
                  Senha: <strong>{credencialGerada.senha}</strong>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCredencialGerada(null)}
              className="rounded p-1 hover:bg-black/5"
              aria-label="Fechar aviso de senha"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, slug ou CNPJ..."
            className="pl-9"
          />
        </div>
        <select
          value={statusFiltro}
          onChange={(e) => setStatusFiltro(e.target.value)}
          className="h-control-form rounded-lg border border-border bg-background px-3 text-sm"
        >
          {STATUS_TENANT_OPCOES.map((op) => (
            <option key={op.valor} value={op.valor}>
              {op.rotulo}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Empresa</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Plano</th>
              {ehAdmin ? <th className="px-4 py-3">Valor mensal</th> : null}
              <th className="px-4 py-3">Usuários</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtrados.map((t) => {
              const suspensa =
                t.assinatura?.status === "suspended" || t.assinatura?.status === "canceled";
              return (
                <tr key={t.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <div className="font-medium">
                      {t.nome}{" "}
                      {t.matriz ? (
                        <Badge tom="marca" className="ml-1">
                          Matriz
                        </Badge>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      /{t.slug} {t.cnpj ? `· ${t.cnpj}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tom={tomStatus(t.assinatura?.status || t.status)}>
                      {nomeDoStatus(t.assinatura?.status || t.status)}
                    </Badge>
                    {t.assinatura?.dias_carencia ? (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Carência: {t.assinatura.dias_carencia}d
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div>{t.assinatura?.plano_nome || "Sem plano"}</div>
                    <div className="text-xs text-muted-foreground">
                      Limite: {t.assinatura?.max_usuarios ?? "—"} usuários
                    </div>
                  </td>
                  {ehAdmin ? (
                    <td className="px-4 py-3 font-medium">
                      {formatarMoedaBRL(t.assinatura?.preco_mensal)}
                    </td>
                  ) : null}
                  <td className="px-4 py-3">{t.usuarios_ativos}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        type="button"
                        variante="contorno"
                        tamanho="pequeno"
                        disabled={pendente}
                        onClick={() => abrirSuporteUsuarios(t)}
                      >
                        <Users className="size-3.5" />
                        Usuários
                      </Button>

                      <Button
                        type="button"
                        variante="contorno"
                        tamanho="pequeno"
                        disabled={pendente}
                        onClick={() =>
                          iniciarTransicao(async () => {
                            const res = await iniciarImpersonation(
                              t.slug,
                              "Acesso assistido pelo Backoffice",
                            );
                            if (res?.erro) setFeedback({ tipo: "erro", texto: res.erro });
                          })
                        }
                      >
                        <UserCheck className="size-3.5" />
                        Acessar como Suporte
                      </Button>

                      {ehAdmin ? (
                        <>
                          <Button
                            type="button"
                            variante="discreto"
                            tamanho="pequeno"
                            disabled={pendente}
                            onClick={() => abrirEdicao(t)}
                          >
                            Editar
                          </Button>
                          {!t.matriz ? (
                            suspensa ? (
                              <Button
                                type="button"
                                variante="contorno"
                                tamanho="pequeno"
                                disabled={pendente}
                                onClick={() =>
                                  iniciarTransicao(async () => {
                                    const res = await alterarStatusTenantPlataforma(
                                      t.slug,
                                      "activate",
                                    );
                                    setFeedback({
                                      tipo: res.erro ? "erro" : "ok",
                                      texto: res.erro || "Empresa reativada.",
                                    });
                                  })
                                }
                              >
                                <PlayCircle className="size-3.5" />
                                Reativar
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variante="perigo"
                                tamanho="pequeno"
                                disabled={pendente}
                                onClick={() =>
                                  iniciarTransicao(async () => {
                                    const res = await alterarStatusTenantPlataforma(
                                      t.slug,
                                      "suspend",
                                    );
                                    setFeedback({
                                      tipo: res.erro ? "erro" : "ok",
                                      texto: res.erro || "Empresa suspensa.",
                                    });
                                  })
                                }
                              >
                                <PauseCircle className="size-3.5" />
                                Suspender
                              </Button>
                            )
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={ehAdmin ? 6 : 5} className="px-4 py-8 text-center text-muted-foreground">
                  Nenhuma empresa encontrada para este filtro.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* Modal Criar / Editar Empresa */}
      {modalAberto && ehAdmin ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editando ? `Editar ${editando.nome}` : "Nova empresa (Tenant)"}
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="rounded p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={salvarModal} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Nome da empresa</label>
                <Input
                  required
                  value={formNome}
                  onChange={(e) => {
                    setFormNome(e.target.value);
                    if (!editando) setFormSlug(sugerirSlug(e.target.value));
                  }}
                />
              </div>
              {!editando ? (
                <div>
                  <label className="mb-1 block text-xs font-medium">Slug (identificador na URL)</label>
                  <Input
                    required
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value.toLowerCase())}
                    placeholder="minha-telecom"
                  />
                </div>
              ) : null}
              <div>
                <label className="mb-1 block text-xs font-medium">CNPJ (opcional)</label>
                <Input
                  value={formCnpj}
                  onChange={(e) => setFormCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Plano SaaS</label>
                  <select
                    value={formPlano}
                    onChange={(e) => setFormPlano(e.target.value)}
                    className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
                  >
                    {planos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} ({formatarMoedaBRL(p.preco_mensal)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Status da assinatura</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
                  >
                    {STATUS_ASSINATURA_OPCOES.map((s) => (
                      <option key={s.valor} value={s.valor}>
                        {s.rotulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Dias de carência em PAST_DUE
                </label>
                <Input
                  type="number"
                  min={0}
                  max={90}
                  value={formCarencia}
                  onChange={(e) => setFormCarencia(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variante="contorno" onClick={() => setModalAberto(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={pendente}>
                  {pendente ? "Salvando..." : editando ? "Salvar alterações" : "Criar empresa"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Suporte Operacional: Usuários do Tenant */}
      {suporteTenant ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Usuários — {suporteTenant.nome}</h2>
                <p className="text-xs text-muted-foreground">
                  Ações de suporte operacional (reset de senha e desbloqueio) são auditadas no PlatformAuditLog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSuporteTenant(null)}
                className="rounded p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            {carregandoUsuarios ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Carregando usuários...</p>
            ) : (
              <div className="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Usuário</th>
                      <th className="px-3 py-2">Perfil</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Suporte</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usuariosTenant.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{u.nome}</div>
                          <div className="text-xs text-muted-foreground">{u.username}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">{u.perfil_nome || "—"}</td>
                        <td className="px-3 py-2">
                          <Badge tom={u.is_active ? "positivo" : "negativo"}>
                            {u.is_active ? "Ativo" : "Bloqueado"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              variante="contorno"
                              tamanho="pequeno"
                              disabled={pendente}
                              onClick={() =>
                                iniciarTransicao(async () => {
                                  const res = await resetarSenhaUsuarioTenant(
                                    suporteTenant.slug,
                                    u.id,
                                  );
                                  if (res.erro) {
                                    setFeedback({ tipo: "erro", texto: res.erro });
                                    return;
                                  }
                                  if (res.senhaTemporaria) {
                                    setCredencialGerada({
                                      titulo: `Nova senha temporária (${suporteTenant.nome})`,
                                      username: res.senhaTemporaria.username,
                                      senha: res.senhaTemporaria.senha,
                                    });
                                  }
                                })
                              }
                            >
                              <KeyRound className="size-3.5" />
                              Resetar senha
                            </Button>
                            {!u.is_active ? (
                              <Button
                                type="button"
                                variante="contorno"
                                tamanho="pequeno"
                                disabled={pendente}
                                onClick={() =>
                                  iniciarTransicao(async () => {
                                    const res = await desbloquearUsuarioTenant(
                                      suporteTenant.slug,
                                      u.id,
                                    );
                                    if (!res.erro) {
                                      setUsuariosTenant((prev) =>
                                        prev.map((item) =>
                                          item.id === u.id ? { ...item, is_active: true } : item,
                                        ),
                                      );
                                    }
                                    setFeedback({
                                      tipo: res.erro ? "erro" : "ok",
                                      texto: res.erro || "Usuário desbloqueado.",
                                    });
                                  })
                                }
                              >
                                <Unlock className="size-3.5" />
                                Desbloquear
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {usuariosTenant.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                          <ShieldAlert className="mx-auto mb-1 size-4" />
                          Nenhum usuário encontrado neste tenant.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
