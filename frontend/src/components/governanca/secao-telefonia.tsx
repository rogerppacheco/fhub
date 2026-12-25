"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  obterTelefoniaTenant,
  salvarTelefoniaTenant,
  testarTelefoniaTenant,
} from "@/lib/acoes-telefonia";
import {
  PROVEDORES_TELEFONIA,
  camposDoProvedor,
  formTelefoniaDeConfig,
  montarPayloadTelefonia,
  rotuloModoConta,
  type ConfigTelefoniaHibrida,
  type FormTelefonia,
} from "@/lib/telefonia-hibrido";

export function SecaoTelefonia({ slug }: { slug: string }) {
  const [cfg, setCfg] = useState<ConfigTelefoniaHibrida | null>(null);
  const [form, setForm] = useState<FormTelefonia>(formTelefoniaDeConfig(null));
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [chamadasAtivas, setChamadasAtivas] = useState<number | null>(null);

  const editavel = cfg?.modo_conta === "byoc" && Boolean(cfg.permitir_cliente_editar);

  useEffect(() => {
    void obterTelefoniaTenant(slug).then((res) => {
      if (res.erro || !res.dados) {
        setErro(res.erro || "Não foi possível carregar a telefonia.");
        return;
      }
      setCfg(res.dados);
      setForm(formTelefoniaDeConfig(res.dados));
    });
  }, [slug]);

  async function salvar(confirmar = false) {
    setErro(null);
    const res = await salvarTelefoniaTenant(
      slug,
      montarPayloadTelefonia(form, { governanca: false, confirmarTroca: confirmar }),
    );
    if (res.chamadasAtivas != null) {
      setChamadasAtivas(res.chamadasAtivas);
      return;
    }
    if (res.erro || !res.dados) {
      setErro(res.erro || "Não foi possível salvar a telefonia.");
      return;
    }
    setCfg(res.dados);
    setForm(formTelefoniaDeConfig(res.dados));
    setOk("Telefonia salva.");
    setChamadasAtivas(null);
  }

  const campos = camposDoProvedor(form.provedor);
  const permitidos = new Set(cfg?.provedores_permitidos || ["desativado"]);

  return (
    <div className="space-y-3 overflow-auto p-1">
      <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
        <p className="font-medium">{cfg?.ativo ? "Ativa" : "Desativada"} · {cfg?.provedor || "desativado"}</p>
        <p>Modo: {rotuloModoConta(cfg?.modo_conta)}</p>
        <p className="text-muted-foreground">
          Último teste: {cfg?.ultimo_teste_status || "ainda não realizado"}
        </p>
      </div>
      {!editavel ? (
        <p className="text-xs text-muted-foreground">
          A telefonia desta empresa é gerenciada pelo Fhub. Os campos ficam somente leitura.
        </p>
      ) : null}
      {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
      {ok ? <p className="text-xs text-emerald-700">{ok}</p> : null}
      {chamadasAtivas != null ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs">
          Existem {chamadasAtivas} chamadas ativas. Confirmar troca de provedor mesmo assim?
          <div className="mt-2">
            <Button type="button" tamanho="pequeno" onClick={() => void salvar(true)}>
              Confirmar troca
            </Button>
          </div>
        </div>
      ) : null}
      <select
        disabled={!editavel}
        value={form.provedor}
        onChange={(e) => setForm((atual) => ({ ...atual, provedor: e.target.value }))}
        className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm"
      >
        {PROVEDORES_TELEFONIA.filter((item) => permitidos.has(item.valor) || item.valor === "desativado").map((item) => (
          <option key={item.valor} value={item.valor}>
            {item.rotulo}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          disabled={!editavel}
          checked={form.ativo}
          onChange={(e) => setForm((atual) => ({ ...atual, ativo: e.target.checked }))}
        />
        Ativo
      </label>
      {campos === "twilio" ? (
        <div className="space-y-2">
          <Input disabled={!editavel} value={form.caller_id_e164} onChange={(e) => setForm((a) => ({ ...a, caller_id_e164: e.target.value }))} placeholder="Caller ID (+E.164)" />
          <Input disabled={!editavel} value={form.twilio_account_sid} onChange={(e) => setForm((a) => ({ ...a, twilio_account_sid: e.target.value }))} placeholder="Account SID" />
          <Input
            disabled={!editavel}
            type="password"
            value={form.twilio_auth_token}
            onChange={(e) => setForm((a) => ({ ...a, twilio_auth_token: e.target.value }))}
            placeholder={cfg?.has_auth_token ? "Configurado — deixe vazio para manter" : "Auth Token"}
          />
        </div>
      ) : null}
      {campos === "zenvia" ? (
        <Input
          disabled={!editavel}
          type="password"
          value={form.zenvia_access_token}
          onChange={(e) => setForm((a) => ({ ...a, zenvia_access_token: e.target.value }))}
          placeholder={cfg?.has_zenvia_access_token ? "Configurado — deixe vazio para manter" : "Token Zenvia"}
        />
      ) : null}
      {campos === "sonax" ? (
        <Input
          disabled={!editavel}
          type="password"
          value={form.sonax_token}
          onChange={(e) => setForm((a) => ({ ...a, sonax_token: e.target.value }))}
          placeholder={cfg?.has_sonax_token ? "Configurado — deixe vazio para manter" : "Token Sonax"}
        />
      ) : null}
      {editavel ? (
        <div className="flex gap-2">
          <Button type="button" variante="contorno" onClick={() => void testarTelefoniaTenant(slug).then((res) => setOk(res.teste?.mensagem || res.erro || null))}>
            Testar credenciais
          </Button>
          <Button type="button" onClick={() => void salvar(false)}>
            Salvar telefonia
          </Button>
        </div>
      ) : null}
    </div>
  );
}
