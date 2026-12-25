"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  obterTelefoniaPlataforma,
  salvarTelefoniaPlataforma,
  testarTelefoniaPlataforma,
} from "@/lib/acoes-telefonia";
import {
  EDGES_TWILIO,
  PROVEDORES_TELEFONIA,
  camposDoProvedor,
  formTelefoniaDeConfig,
  montarPayloadTelefonia,
  rotuloModoConta,
  type ConfigTelefoniaHibrida,
  type FormTelefonia,
} from "@/lib/telefonia-hibrido";

export function AbaTelefoniaPlataforma({ empresaId }: { empresaId: number }) {
  const [cfg, setCfg] = useState<ConfigTelefoniaHibrida | null>(null);
  const [form, setForm] = useState<FormTelefonia>(formTelefoniaDeConfig(null));
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [chamadasAtivas, setChamadasAtivas] = useState<number | null>(null);
  const [historicoAberto, setHistoricoAberto] = useState(false);

  useEffect(() => {
    let ativo = true;
    void obterTelefoniaPlataforma(empresaId).then((res) => {
      if (!ativo) return;
      setCarregando(false);
      if (res.erro || !res.dados) {
        setErro(res.erro || "Não foi possível carregar a telefonia.");
        return;
      }
      setCfg(res.dados);
      setForm(formTelefoniaDeConfig(res.dados));
    });
    return () => {
      ativo = false;
    };
  }, [empresaId]);

  function atualizar<K extends keyof FormTelefonia>(campo: K, valor: FormTelefonia[K]) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
  }

  async function salvar(confirmar = false) {
    setErro(null);
    setOk(null);
    setSalvando(true);
    const res = await salvarTelefoniaPlataforma(
      empresaId,
      montarPayloadTelefonia(form, { governanca: true, confirmarTroca: confirmar }),
    );
    setSalvando(false);
    if (res.chamadasAtivas != null) {
      setChamadasAtivas(res.chamadasAtivas);
      return;
    }
    setChamadasAtivas(null);
    if (res.erro || !res.dados) {
      setErro(res.erro || "Não foi possível salvar a telefonia.");
      return;
    }
    setCfg(res.dados);
    setForm(formTelefoniaDeConfig(res.dados));
    setOk("Telefonia salva.");
  }

  async function testar() {
    setErro(null);
    setOk(null);
    const res = await testarTelefoniaPlataforma(empresaId);
    if (res.erro || !res.teste) {
      setErro(res.erro || "Não foi possível testar as credenciais.");
      return;
    }
    setOk(res.teste.mensagem);
    const atualizado = await obterTelefoniaPlataforma(empresaId);
    if (atualizado.dados) setCfg(atualizado.dados);
  }

  const campos = camposDoProvedor(form.provedor);

  if (carregando) {
    return <p className="text-sm text-muted-foreground">Carregando telefonia...</p>;
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{cfg?.ativo ? "Ativa" : "Desativada"}</span>
          <span>Provedor: {cfg?.provedor || "desativado"}</span>
          <span className="rounded-full border border-border px-2 py-0.5">
            {rotuloModoConta(cfg?.modo_conta)}
          </span>
        </div>
        <p className="mt-1 text-muted-foreground">
          Último teste: {cfg?.ultimo_teste_ok_em || "ainda não realizado"}
          {cfg?.ultimo_teste_status ? ` — ${cfg.ultimo_teste_status}` : ""}
        </p>
      </div>

      {cfg?.fernet_key_configurada === false ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          A chave de criptografia do servidor precisa estar configurada para salvar segredos.
        </p>
      ) : null}

      {erro ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {erro}
        </p>
      ) : null}
      {ok ? <p className="text-xs text-emerald-700">{ok}</p> : null}

      {chamadasAtivas != null ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <p>Existem {chamadasAtivas} chamadas ativas. Confirmar troca de provedor mesmo assim?</p>
          <div className="mt-2 flex gap-2">
            <Button type="button" tamanho="pequeno" onClick={() => void salvar(true)}>
              Confirmar troca
            </Button>
            <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setChamadasAtivas(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      <div>
        <label className="mb-1 block text-xs font-medium">Provedor</label>
        <select
          value={form.provedor}
          onChange={(e) => atualizar("provedor", e.target.value)}
          className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm"
        >
          {PROVEDORES_TELEFONIA.map((item) => (
            <option key={item.valor} value={item.valor}>
              {item.rotulo}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 text-xs font-medium">
        <input type="checkbox" checked={form.ativo} onChange={(e) => atualizar("ativo", e.target.checked)} />
        Ativo
      </label>

      <div>
        <label className="mb-1 block text-xs font-medium">Modelo de conta</label>
        <select
          value={form.modo_conta}
          onChange={(e) => atualizar("modo_conta", e.target.value === "byoc" ? "byoc" : "fhub_gerenciado")}
          className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm"
        >
          <option value="fhub_gerenciado">Gerenciada pelo Fhub</option>
          <option value="byoc">Conta própria da empresa (BYOC)</option>
        </select>
      </div>

      {form.modo_conta === "byoc" ? (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold">Governança BYOC</p>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={form.permitir_cliente_editar}
              onChange={(e) => atualizar("permitir_cliente_editar", e.target.checked)}
            />
            Permitir Admin da empresa editar credenciais
          </label>
          <p className="text-xs font-medium">Provedores permitidos</p>
          {PROVEDORES_TELEFONIA.map((item) => (
            <label key={item.valor} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.provedores_permitidos.includes(item.valor)}
                onChange={(e) => {
                  const atuais = new Set(form.provedores_permitidos);
                  if (e.target.checked) atuais.add(item.valor);
                  else atuais.delete(item.valor);
                  atualizar("provedores_permitidos", Array.from(atuais));
                }}
              />
              {item.rotulo}
            </label>
          ))}
        </div>
      ) : null}

      {campos === "twilio" ? (
        <div className="space-y-2">
          <Input placeholder="Account SID" value={form.twilio_account_sid} onChange={(e) => atualizar("twilio_account_sid", e.target.value)} />
          <Input
            type="password"
            autoComplete="new-password"
            placeholder={cfg?.has_auth_token ? "Configurado — deixe vazio para manter" : "Auth Token"}
            value={form.twilio_auth_token}
            onChange={(e) => atualizar("twilio_auth_token", e.target.value)}
          />
          <Input placeholder="API Key SID" value={form.twilio_api_key_sid} onChange={(e) => atualizar("twilio_api_key_sid", e.target.value)} />
          <Input
            type="password"
            autoComplete="new-password"
            placeholder={cfg?.has_api_key_secret ? "Configurado — deixe vazio para manter" : "API Key Secret"}
            value={form.twilio_api_key_secret}
            onChange={(e) => atualizar("twilio_api_key_secret", e.target.value)}
          />
          <Input placeholder="TwiML App SID" value={form.twilio_twiml_app_sid} onChange={(e) => atualizar("twilio_twiml_app_sid", e.target.value)} />
          <Input placeholder="Caller ID (+E.164)" value={form.caller_id_e164} onChange={(e) => atualizar("caller_id_e164", e.target.value)} />
          <select
            value={form.twilio_edge}
            onChange={(e) => atualizar("twilio_edge", e.target.value)}
            className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            {EDGES_TWILIO.map((edge) => (
              <option key={edge} value={edge}>
                {edge}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={form.twilio_dual_channel}
              onChange={(e) => atualizar("twilio_dual_channel", e.target.checked)}
            />
            Gravação dual channel
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={form.twilio_apagar_apos_r2}
              onChange={(e) => atualizar("twilio_apagar_apos_r2", e.target.checked)}
            />
            Apagar cópia na Twilio após salvar no R2
          </label>
        </div>
      ) : null}

      {campos === "zenvia" ? (
        <Input
          type="password"
          autoComplete="new-password"
          placeholder={cfg?.has_zenvia_access_token ? "Configurado — deixe vazio para manter" : "Token Zenvia"}
          value={form.zenvia_access_token}
          onChange={(e) => atualizar("zenvia_access_token", e.target.value)}
        />
      ) : null}

      {campos === "sonax" ? (
        <Input
          type="password"
          autoComplete="new-password"
          placeholder={cfg?.has_sonax_token ? "Configurado — deixe vazio para manter" : "Token Sonax"}
          value={form.sonax_token}
          onChange={(e) => atualizar("sonax_token", e.target.value)}
        />
      ) : null}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variante="contorno" onClick={() => void testar()}>
          Testar credenciais
        </Button>
        <Button type="button" disabled={salvando} onClick={() => void salvar(false)}>
          {salvando ? "Salvando..." : "Salvar telefonia"}
        </Button>
      </div>

      <div>
        <button
          type="button"
          className="text-xs font-medium underline"
          onClick={() => setHistoricoAberto((v) => !v)}
        >
          {historicoAberto ? "Ocultar histórico" : "Ver histórico"}
        </button>
        {historicoAberto ? (
          <ul className="mt-2 max-h-32 space-y-1 overflow-auto text-xs text-muted-foreground">
            {(cfg?.auditoria || []).length === 0 ? <li>Nenhuma alteração registrada.</li> : null}
            {(cfg?.auditoria || []).map((item) => (
              <li key={item.id}>
                {item.criado_em || ""} · {item.origem}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
