"use client";

import {
  Building2,
  CheckCircle2,
  Circle,
  LoaderCircle,
  Phone,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { atualizarVenda, criarVenda } from "@/lib/acoes-vendas";
import type { FormaDePagamento, Plano } from "@/lib/cadastros-modelos";
import { cn } from "@/lib/utils";
import { VENDA_INICIAL, type EstadoDaVenda, type VendaResumo } from "@/lib/vendas-modelos";
import type { VendedorOpcao } from "@/lib/vendas";

type Prefill = Partial<{
  cliente_cpf_cnpj: string;
  cliente_nome_razao_social: string;
  cliente_email: string;
  telefone1: string;
  telefone2: string;
}>;

type StatusOpcao = { id: number; nome: string; tipo?: string };

type Props = {
  slug: string;
  planos: Plano[];
  formas: FormaDePagamento[];
  statusTratamento?: StatusOpcao[];
  statusEsteira?: StatusOpcao[];
  vendedores?: VendedorOpcao[];
  prefill?: Prefill;
  venda?: VendaResumo;
  /** Mantido por compatibilidade; na criação não libera blocos de gestão. */
  podeGestao?: boolean;
  formaEntradaInicial?: "APP" | "SEM_APP";
};

function apenasDigitos(valor: string) {
  return valor.replace(/\D/g, "");
}

function mascaraCpf(valor: string) {
  const d = apenasDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function mascaraCpfCnpj(valor: string) {
  const d = apenasDigitos(valor).slice(0, 14);
  if (d.length <= 11) return mascaraCpf(d);
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function mascaraCelular(valor: string) {
  const d = apenasDigitos(valor).slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function mascaraFixo(valor: string) {
  const d = apenasDigitos(valor).slice(0, 10);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}

function mascaraCep(valor: string) {
  const d = apenasDigitos(valor).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function SegmentedControl<T extends string>({
  rotulo,
  valor,
  opcoes,
  onChange,
  desabilitado = false,
}: {
  rotulo: string;
  valor: T;
  opcoes: { valor: T; texto: string }[];
  onChange: (proximo: T) => void;
  desabilitado?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      className="inline-flex w-full rounded-lg border border-border bg-muted p-0.5 sm:w-auto"
    >
      {opcoes.map((op) => {
        const ativo = op.valor === valor;
        return (
          <button
            key={op.valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            disabled={desabilitado}
            onClick={() => onChange(op.valor)}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial",
              ativo
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {op.texto}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Wrapper responsável por garantir reset completo no fluxo "+ Nova venda" mesmo quando o
 * Next.js 16 (`cacheComponents: true`) mantém o segmento preservado em `<Activity mode="hidden">`.
 * No React 19, o cleanup de `useEffect` roda quando `<Activity>` oculta o segmento: incrementar
 * `resetKey` desmonta e remonta o formulário interno (zerando estados, `useActionState` e inputs).
 */
export function FormularioDeVenda(props: Props) {
  const editando = Boolean(props.venda?.id);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    if (editando) return;
    return () => {
      setResetKey((k) => k + 1);
    };
  }, [editando]);

  return (
    <FormularioDeVendaInterno
      key={editando ? `edit-${props.venda!.id}` : `nova-${resetKey}`}
      {...props}
      onResetar={() => {
        if (!editando) setResetKey((k) => k + 1);
      }}
    />
  );
}

function FormularioDeVendaInterno({
  slug,
  planos,
  formas,
  statusTratamento = [],
  statusEsteira = [],
  vendedores = [],
  prefill,
  venda,
  formaEntradaInicial = "APP",
  onResetar,
}: Props & { onResetar: () => void }) {
  const router = useRouter();
  const editando = Boolean(venda?.id);

  // Configuração da venda
  const [formaEntrada, setFormaEntrada] = useState<"APP" | "SEM_APP">(
    (venda?.forma_entrada || formaEntradaInicial || "APP").toUpperCase() === "SEM_APP"
      ? "SEM_APP"
      : "APP",
  );
  const [temFixo, setTemFixo] = useState<boolean>(Boolean(venda?.tem_fixo));
  const [temPortabilidade, setTemPortabilidade] = useState<boolean>(
    Boolean(venda?.tem_fixo && venda?.tem_portabilidade_fixo),
  );
  const [numeroFixoPortabilidade, setNumeroFixoPortabilidade] = useState<string>(
    mascaraFixo(venda?.numero_fixo_portabilidade ?? ""),
  );
  const [geradaOs, setGeradaOs] = useState<boolean>(Boolean(venda?.gerada_os_automatica));

  // Cliente (controlados para máscaras, Consulta CNPJ e Resumo em tempo real)
  const [cpfCnpj, setCpfCnpj] = useState<string>(
    mascaraCpfCnpj(venda?.cliente_cpf_cnpj ?? prefill?.cliente_cpf_cnpj ?? ""),
  );
  const [nome, setNome] = useState<string>(
    venda?.cliente_nome_razao_social ?? prefill?.cliente_nome_razao_social ?? "",
  );
  const [nomeMae, setNomeMae] = useState<string>(venda?.nome_mae ?? "");
  const [dataNascimento, setDataNascimento] = useState<string>(venda?.data_nascimento ?? "");
  const [email, setEmail] = useState<string>(venda?.cliente_email ?? prefill?.cliente_email ?? "");
  const [telefone1, setTelefone1] = useState<string>(
    mascaraCelular(venda?.telefone1 ?? prefill?.telefone1 ?? ""),
  );
  const [telefone2, setTelefone2] = useState<string>(
    mascaraCelular(venda?.telefone2 ?? prefill?.telefone2 ?? ""),
  );
  const [cpfRep, setCpfRep] = useState<string>(mascaraCpf(venda?.cpf_representante_legal ?? ""));
  const [nomeRep, setNomeRep] = useState<string>(venda?.nome_representante_legal ?? "");

  // Endereço (controlados para ViaCEP / Consultar CNPJ e checklist)
  const [cep, setCep] = useState<string>(mascaraCep(venda?.cep ?? ""));
  const [logradouro, setLogradouro] = useState<string>(venda?.logradouro ?? "");
  const [numeroResidencia, setNumeroResidencia] = useState<string>(venda?.numero_residencia ?? "");
  const [complemento, setComplemento] = useState<string>(venda?.complemento ?? "");
  const [bairro, setBairro] = useState<string>(venda?.bairro ?? "");
  const [cidade, setCidade] = useState<string>(venda?.cidade ?? "");
  const [estadoUf, setEstadoUf] = useState<string>(venda?.estado ?? "");
  const [pontoReferencia, setPontoReferencia] = useState<string>(venda?.ponto_referencia ?? "");

  // Comercial
  const [planoId, setPlanoId] = useState<string>(String(venda?.plano?.id ?? ""));
  const [formaPagamentoId, setFormaPagamentoId] = useState<string>(
    String(venda?.forma_pagamento?.id ?? ""),
  );

  // Estados de consulta externa (ViaCEP e CNPJ) com AbortController
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  const cepAbortRef = useRef<AbortController | null>(null);
  const ultimoCepBuscadoRef = useRef<string>("");

  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [avisoCnpj, setAvisoCnpj] = useState<string | null>(null);
  const cnpjAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      cepAbortRef.current?.abort();
      cnpjAbortRef.current?.abort();
    };
  }, []);

  const acaoSalvar = editando ? atualizarVenda : criarVenda;
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDaVenda, formulario: FormData) => acaoSalvar(anterior, formulario),
    VENDA_INICIAL,
  );

  useEffect(() => {
    if (estado.ok && estado.id && !editando) {
      onResetar();
      router.replace(`/t/${slug}/vendas/${estado.id}`);
    }
  }, [estado, router, slug, editando, onResetar]);

  async function buscarCep(cepAlvo: string) {
    const digits = apenasDigitos(cepAlvo);
    if (digits.length !== 8) return;
    cepAbortRef.current?.abort();
    const ctrl = new AbortController();
    cepAbortRef.current = ctrl;
    ultimoCepBuscadoRef.current = digits;
    setBuscandoCep(true);
    setAvisoCep(null);

    try {
      const r = await fetch(`/t/${slug}/vendas/viacep?cep=${encodeURIComponent(digits)}`, {
        cache: "no-store",
        signal: ctrl.signal,
      });
      const dados = (await r.json().catch(() => null)) as {
        erro?: boolean | string;
        message?: string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      } | null;

      if (ctrl.signal.aborted) return;

      if (!r.ok || !dados || dados.erro) {
        setAvisoCep(
          (typeof dados?.erro === "string" ? dados.erro : dados?.message) ||
            "CEP não encontrado. Preencha o endereço manualmente.",
        );
        return;
      }
      if (dados.logradouro) setLogradouro(dados.logradouro.toUpperCase());
      if (dados.bairro) setBairro(dados.bairro.toUpperCase());
      if (dados.localidade) setCidade(dados.localidade.toUpperCase());
      if (dados.uf) setEstadoUf(dados.uf.toUpperCase());
    } catch {
      if (!ctrl.signal.aborted) {
        setAvisoCep("Serviço de CEP indisponível agora. Preencha manualmente.");
      }
    } finally {
      if (!ctrl.signal.aborted) setBuscandoCep(false);
    }
  }

  async function consultarCnpj() {
    const digits = apenasDigitos(cpfCnpj);
    if (digits.length !== 14) return;
    cnpjAbortRef.current?.abort();
    const ctrl = new AbortController();
    cnpjAbortRef.current = ctrl;
    setBuscandoCnpj(true);
    setAvisoCnpj(null);

    try {
      const r = await fetch(`/t/${slug}/vendas/dados-cnpj?cnpj=${encodeURIComponent(digits)}`, {
        cache: "no-store",
        signal: ctrl.signal,
      });
      const dados = (await r.json().catch(() => null)) as {
        erro?: string;
        razao_social?: string;
        cep?: string;
        logradouro?: string;
        numero?: string;
        complemento?: string;
        bairro?: string;
        municipio?: string;
        cidade?: string;
        uf?: string;
      } | null;

      if (ctrl.signal.aborted) return;

      if (!r.ok || !dados || (dados.erro && !dados.razao_social)) {
        setAvisoCnpj(
          dados?.erro || "Não foi possível consultar o CNPJ agora. Preencha manualmente.",
        );
        return;
      }
      if (dados.razao_social) setNome(dados.razao_social.toUpperCase());
      if (dados.cep) setCep(mascaraCep(dados.cep));
      if (dados.logradouro) setLogradouro(dados.logradouro.toUpperCase());
      if (dados.numero) setNumeroResidencia(String(dados.numero).toUpperCase());
      if (dados.complemento) setComplemento(dados.complemento.toUpperCase());
      if (dados.bairro) setBairro(dados.bairro.toUpperCase());
      const cid = dados.municipio || dados.cidade;
      if (cid) setCidade(cid.toUpperCase());
      if (dados.uf) setEstadoUf(dados.uf.toUpperCase());
    } catch {
      if (!ctrl.signal.aborted) {
        setAvisoCnpj("Consulta de CNPJ indisponível agora. Preencha manualmente.");
      }
    } finally {
      if (!ctrl.signal.aborted) setBuscandoCnpj(false);
    }
  }

  const planosAtivos = planos.filter((p) => p.ativo !== false);
  const formasAtivas = formas.filter((f) => f.ativo !== false);

  const semApp = formaEntrada === "SEM_APP";
  const ehCnpj = apenasDigitos(cpfCnpj).length === 14;
  const planoSelecionado = planosAtivos.find((p) => String(p.id) === planoId) ?? venda?.plano ?? null;

  // Checklist de obrigatórios em tempo real
  const checklist: { id: string; rotulo: string; ok: boolean }[] = [
    {
      id: "cpf",
      rotulo: ehCnpj ? "CNPJ (14 dígitos)" : "CPF/CNPJ",
      ok: [11, 14].includes(apenasDigitos(cpfCnpj).length),
    },
    { id: "nome", rotulo: "Nome / razão social", ok: nome.trim().length >= 2 },
    {
      id: "tel1",
      rotulo: "Telefone 1 (11 dígitos)",
      ok: apenasDigitos(telefone1).length === 11,
    },
    {
      id: "tel2",
      rotulo: "Telefone 2 (11 dígitos)",
      ok: apenasDigitos(telefone2).length === 11,
    },
  ];

  if (temFixo && temPortabilidade) {
    checklist.push({
      id: "fixo_port",
      rotulo: "Número fixo a portar (10 dígitos)",
      ok: apenasDigitos(numeroFixoPortabilidade).length === 10,
    });
  }

  if (ehCnpj) {
    checklist.push({
      id: "rep",
      rotulo: "Representante legal (CPF + nome)",
      ok: apenasDigitos(cpfRep).length === 11 && nomeRep.trim().length >= 2,
    });
  }

  if (semApp) {
    checklist.push(
      { id: "email", rotulo: "E-mail do cliente", ok: email.includes("@") },
      {
        id: "end",
        rotulo: "Endereço completo (CEP, rua, nº, bairro, cidade, UF, ref.)",
        ok:
          apenasDigitos(cep).length === 8 &&
          logradouro.trim().length > 0 &&
          numeroResidencia.trim().length > 0 &&
          bairro.trim().length > 0 &&
          cidade.trim().length > 0 &&
          estadoUf.trim().length === 2 &&
          pontoReferencia.trim().length > 0,
      },
      { id: "plano", rotulo: "Plano selecionado", ok: Boolean(planoId) },
      { id: "pagto", rotulo: "Forma de pagamento", ok: Boolean(formaPagamentoId) },
    );
  }

  const faltantes = checklist.filter((item) => !item.ok);

  return (
    <form
      action={acao}
      noValidate
      className="grid items-start gap-5 pb-20 lg:grid-cols-[minmax(0,1fr)_320px] lg:pb-0"
    >
      <input type="hidden" name="slug" value={slug} />
      {editando ? <input type="hidden" name="venda_id" value={venda!.id} /> : null}
      <input type="hidden" name="forma_entrada" value={formaEntrada} />
      <input type="hidden" name="tem_fixo" value={temFixo ? "true" : "false"} />
      <input
        type="hidden"
        name="tem_portabilidade_fixo"
        value={temFixo && temPortabilidade ? "true" : "false"}
      />
      <input
        type="hidden"
        name="numero_fixo_portabilidade"
        value={temFixo && temPortabilidade ? numeroFixoPortabilidade : ""}
      />
      <input
        type="hidden"
        name="gerada_os_automatica"
        value={semApp && geradaOs ? "true" : "false"}
      />

      {/* Coluna principal (esquerda) */}
      <div className="flex min-w-0 flex-col gap-4">
        {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}
        {estado.ok && editando ? (
          <p
            role="status"
            className="rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-sm font-medium text-foreground"
          >
            {estado.detalhe || "Venda salva."}
          </p>
        ) : null}

        {/* 1. Card Configuração da venda (dinâmico, sem wizard bloqueante) */}
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Configuração da venda</h2>
            <span className="text-xs text-muted-foreground">
              Alterne livremente — os dados digitados são preservados
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Canal de entrada</span>
              <SegmentedControl
                rotulo="Canal de entrada"
                valor={formaEntrada}
                desabilitado={editando}
                opcoes={[
                  { valor: "APP", texto: "Via APP" },
                  { valor: "SEM_APP", texto: "Sem APP" },
                ]}
                onChange={(proximo) => setFormaEntrada(proximo)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Telefone fixo</span>
              <SegmentedControl
                rotulo="Telefone fixo"
                valor={temFixo ? "sim" : "nao"}
                opcoes={[
                  { valor: "nao", texto: "Sem fixo" },
                  { valor: "sim", texto: "Com fixo" },
                ]}
                onChange={(proximo) => {
                  const ativo = proximo === "sim";
                  setTemFixo(ativo);
                  if (!ativo) {
                    setTemPortabilidade(false);
                    setNumeroFixoPortabilidade("");
                  }
                }}
              />
            </div>

            {semApp ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Gerada O.S. automática?
                </span>
                <SegmentedControl
                  rotulo="Gerada O.S. automática"
                  valor={geradaOs ? "sim" : "nao"}
                  opcoes={[
                    { valor: "nao", texto: "Não" },
                    { valor: "sim", texto: "Sim" },
                  ]}
                  onChange={(proximo) => setGeradaOs(proximo === "sim")}
                />
              </div>
            ) : null}
          </div>

          {temFixo ? (
            <div className="grid items-start gap-3 rounded-xl border border-border bg-muted/40 p-3 sm:grid-cols-[auto_minmax(0,1fr)]">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-foreground">Portabilidade de fixo?</span>
                <SegmentedControl
                  rotulo="Portabilidade de fixo"
                  valor={temPortabilidade ? "sim" : "nao"}
                  opcoes={[
                    { valor: "nao", texto: "Não" },
                    { valor: "sim", texto: "Sim" },
                  ]}
                  onChange={(proximo) => {
                    const ativo = proximo === "sim";
                    setTemPortabilidade(ativo);
                    if (!ativo) setNumeroFixoPortabilidade("");
                  }}
                />
              </div>

              {temPortabilidade ? (
                <Campo
                  id="venda-fixo-port"
                  rotulo="Número fixo a portar"
                  erro={estado.erros?.numero_fixo_portabilidade}
                >
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      {...atributosDoCampo("venda-fixo-port", {
                        erro: estado.erros?.numero_fixo_portabilidade,
                      })}
                      value={numeroFixoPortabilidade}
                      onChange={(e) => setNumeroFixoPortabilidade(mascaraFixo(e.target.value))}
                      placeholder="(31) 3333-4444"
                      inputMode="tel"
                      maxLength={14}
                      required
                      className="pl-8 font-mono tabular-nums"
                    />
                  </div>
                </Campo>
              ) : (
                <p className="self-center text-xs text-muted-foreground">
                  Será habilitada uma nova linha fixa sem portabilidade.
                </p>
              )}
            </div>
          ) : null}
        </section>

        {/* 2. Card Cliente (grid 12 colunas) */}
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Cliente</h2>
            {ehCnpj ? (
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                disabled={buscandoCnpj}
                onClick={() => void consultarCnpj()}
              >
                {buscandoCnpj ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Building2 className="size-3.5" aria-hidden="true" />
                )}
                {buscandoCnpj ? "Consultando CNPJ…" : "Consultar CNPJ"}
              </Button>
            ) : null}
          </div>

          {avisoCnpj ? (
            <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs text-warning">
              {avisoCnpj}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <Campo id="venda-cpf" rotulo="CPF/CNPJ" erro={estado.erros?.cliente_cpf_cnpj}>
                <Input
                  {...atributosDoCampo("venda-cpf", { erro: estado.erros?.cliente_cpf_cnpj })}
                  name="cliente_cpf_cnpj"
                  value={cpfCnpj}
                  onChange={(e) => {
                    setCpfCnpj(mascaraCpfCnpj(e.target.value));
                    if (avisoCnpj) setAvisoCnpj(null);
                  }}
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                  maxLength={18}
                  required
                  className="font-mono tabular-nums"
                />
              </Campo>
            </div>

            <div className="sm:col-span-8">
              <Campo
                id="venda-nome"
                rotulo="Nome / razão social"
                erro={estado.erros?.cliente_nome_razao_social}
              >
                <Input
                  {...atributosDoCampo("venda-nome", {
                    erro: estado.erros?.cliente_nome_razao_social,
                  })}
                  name="cliente_nome_razao_social"
                  value={nome}
                  onChange={(e) => setNome(e.target.value.toUpperCase())}
                  maxLength={255}
                  required
                  className="uppercase"
                />
              </Campo>
            </div>

            {semApp ? (
              <>
                <div className="sm:col-span-3">
                  <Campo
                    id="venda-nasc"
                    rotulo="Data de nascimento"
                    opcional
                    erro={estado.erros?.data_nascimento}
                  >
                    <Input
                      type="date"
                      name="data_nascimento"
                      value={dataNascimento}
                      onChange={(e) => setDataNascimento(e.target.value)}
                    />
                  </Campo>
                </div>
                <div className="sm:col-span-5">
                  <Campo id="venda-mae" rotulo="Nome da mãe" opcional erro={estado.erros?.nome_mae}>
                    <Input
                      name="nome_mae"
                      value={nomeMae}
                      onChange={(e) => setNomeMae(e.target.value.toUpperCase())}
                      className="uppercase"
                    />
                  </Campo>
                </div>
                <div className="sm:col-span-4">
                  <Campo id="venda-email" rotulo="E-mail" erro={estado.erros?.cliente_email}>
                    <Input
                      type="email"
                      name="cliente_email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required={semApp}
                    />
                  </Campo>
                </div>
              </>
            ) : (
              <input type="hidden" name="cliente_email" value="" />
            )}

            <div className="sm:col-span-6">
              <Campo
                id="venda-tel1"
                rotulo="Telefone 1 (WhatsApp)"
                erro={estado.erros?.telefone1}
              >
                <Input
                  {...atributosDoCampo("venda-tel1", { erro: estado.erros?.telefone1 })}
                  name="telefone1"
                  value={telefone1}
                  onChange={(e) => setTelefone1(mascaraCelular(e.target.value))}
                  placeholder="(31) 99999-9999"
                  inputMode="tel"
                  maxLength={15}
                  required
                  className="font-mono tabular-nums"
                />
              </Campo>
            </div>

            <div className="sm:col-span-6">
              <Campo id="venda-tel2" rotulo="Telefone 2" erro={estado.erros?.telefone2}>
                <Input
                  {...atributosDoCampo("venda-tel2", { erro: estado.erros?.telefone2 })}
                  name="telefone2"
                  value={telefone2}
                  onChange={(e) => setTelefone2(mascaraCelular(e.target.value))}
                  placeholder="(31) 99999-9999"
                  inputMode="tel"
                  maxLength={15}
                  required
                  className="font-mono tabular-nums"
                />
              </Campo>
            </div>

            {ehCnpj ? (
              <>
                <div className="sm:col-span-5">
                  <Campo
                    id="venda-cpf-rep"
                    rotulo="CPF representante legal"
                    erro={estado.erros?.cpf_representante_legal}
                  >
                    <Input
                      name="cpf_representante_legal"
                      value={cpfRep}
                      onChange={(e) => setCpfRep(mascaraCpf(e.target.value))}
                      placeholder="000.000.000-00"
                      inputMode="numeric"
                      maxLength={14}
                      required
                      className="font-mono tabular-nums"
                    />
                  </Campo>
                </div>
                <div className="sm:col-span-7">
                  <Campo
                    id="venda-nome-rep"
                    rotulo="Nome representante legal"
                    erro={estado.erros?.nome_representante_legal}
                  >
                    <Input
                      name="nome_representante_legal"
                      value={nomeRep}
                      onChange={(e) => setNomeRep(e.target.value.toUpperCase())}
                      className="uppercase"
                      required
                    />
                  </Campo>
                </div>
              </>
            ) : null}
          </div>
        </section>

        {/* 3. Card Endereço (Sem APP) */}
        {semApp ? (
          <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Endereço</h2>
              {buscandoCep ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin text-primary" aria-hidden="true" />
                  Consultando CEP…
                </span>
              ) : null}
            </div>

            {avisoCep ? (
              <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs text-warning">
                {avisoCep}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <Campo id="venda-cep" rotulo="CEP" erro={estado.erros?.cep}>
                  <div className="flex gap-1.5">
                    <Input
                      name="cep"
                      value={cep}
                      onChange={(e) => {
                        const formatado = mascaraCep(e.target.value);
                        setCep(formatado);
                        if (avisoCep) setAvisoCep(null);
                        const digits = apenasDigitos(formatado);
                        if (digits.length === 8 && digits !== ultimoCepBuscadoRef.current) {
                          void buscarCep(formatado);
                        }
                      }}
                      onBlur={() => {
                        const digits = apenasDigitos(cep);
                        if (digits.length === 8 && digits !== ultimoCepBuscadoRef.current) {
                          void buscarCep(cep);
                        }
                      }}
                      placeholder="00000-000"
                      inputMode="numeric"
                      maxLength={9}
                      required
                      className="font-mono tabular-nums"
                    />
                    <Button
                      type="button"
                      variante="contorno"
                      tamanho="icone"
                      disabled={buscandoCep || apenasDigitos(cep).length !== 8}
                      title="Buscar CEP"
                      aria-label="Buscar CEP"
                      onClick={() => void buscarCep(cep)}
                    >
                      {buscandoCep ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Search className="size-4" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </Campo>
              </div>

              <div className="sm:col-span-6">
                <Campo id="venda-log" rotulo="Logradouro" erro={estado.erros?.logradouro}>
                  <Input
                    name="logradouro"
                    value={logradouro}
                    onChange={(e) => setLogradouro(e.target.value.toUpperCase())}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-2">
                <Campo id="venda-num" rotulo="Número" erro={estado.erros?.numero_residencia}>
                  <Input
                    name="numero_residencia"
                    value={numeroResidencia}
                    onChange={(e) => setNumeroResidencia(e.target.value.toUpperCase())}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-4">
                <Campo id="venda-comp" rotulo="Complemento" opcional>
                  <Input
                    name="complemento"
                    value={complemento}
                    onChange={(e) => setComplemento(e.target.value.toUpperCase())}
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-3">
                <Campo id="venda-bairro" rotulo="Bairro" erro={estado.erros?.bairro}>
                  <Input
                    name="bairro"
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value.toUpperCase())}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-3">
                <Campo id="venda-cidade" rotulo="Cidade" erro={estado.erros?.cidade}>
                  <Input
                    name="cidade"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value.toUpperCase())}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-2">
                <Campo id="venda-uf" rotulo="UF" erro={estado.erros?.estado}>
                  <Input
                    name="estado"
                    value={estadoUf}
                    onChange={(e) => setEstadoUf(e.target.value.toUpperCase())}
                    maxLength={2}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>

              <div className="sm:col-span-12">
                <Campo
                  id="venda-ref"
                  rotulo="Ponto de referência"
                  erro={estado.erros?.ponto_referencia}
                >
                  <Input
                    name="ponto_referencia"
                    value={pontoReferencia}
                    onChange={(e) => setPontoReferencia(e.target.value.toUpperCase())}
                    required
                    className="uppercase"
                  />
                </Campo>
              </div>
            </div>
          </section>
        ) : null}

        {/* 4. Card Comercial */}
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">Comercial</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            {(semApp || editando) && (
              <>
                <div className="sm:col-span-6">
                  <Campo id="venda-plano" rotulo="Plano" erro={estado.erros?.plano}>
                    <Select
                      name="plano"
                      value={planoId}
                      onChange={(e) => setPlanoId(e.target.value)}
                      required={semApp}
                    >
                      <option value="">Selecione</option>
                      {planosAtivos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.operadora_nome ? `${p.operadora_nome} — ` : ""}
                          {p.nome}
                        </option>
                      ))}
                    </Select>
                  </Campo>
                </div>
                <div className="sm:col-span-6">
                  <Campo
                    id="venda-pagto"
                    rotulo="Forma de pagamento"
                    erro={estado.erros?.forma_pagamento}
                  >
                    <Select
                      name="forma_pagamento"
                      value={formaPagamentoId}
                      onChange={(e) => setFormaPagamentoId(e.target.value)}
                      required={semApp}
                    >
                      <option value="">Selecione</option>
                      {formasAtivas.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nome}
                        </option>
                      ))}
                    </Select>
                  </Campo>
                </div>
              </>
            )}

            {editando ? (
              <>
                <div className="sm:col-span-4">
                  <Campo id="venda-os" rotulo="O.S." opcional>
                    <Input
                      name="ordem_servico"
                      defaultValue={venda?.ordem_servico ?? ""}
                      className="font-mono tabular-nums"
                    />
                  </Campo>
                </div>
                {statusTratamento.length > 0 ? (
                  <div className="sm:col-span-4">
                    <Campo id="venda-st" rotulo="Status tratamento" opcional>
                      <Select
                        name="status_tratamento"
                        defaultValue={String(venda?.status_tratamento?.id ?? "")}
                      >
                        <option value="">—</option>
                        {statusTratamento.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nome}
                          </option>
                        ))}
                      </Select>
                    </Campo>
                  </div>
                ) : null}
                {statusEsteira.length > 0 ? (
                  <div className="sm:col-span-4">
                    <Campo id="venda-se" rotulo="Status esteira" opcional>
                      <Select
                        name="status_esteira"
                        defaultValue={String(venda?.status_esteira?.id ?? "")}
                      >
                        <option value="">—</option>
                        {statusEsteira.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nome}
                          </option>
                        ))}
                      </Select>
                    </Campo>
                  </div>
                ) : null}
                {vendedores.length > 0 ? (
                  <div className="sm:col-span-6">
                    <Campo id="venda-vend" rotulo="Vendedor" opcional>
                      <Select name="vendedor" defaultValue={String(venda?.vendedor ?? "")}>
                        <option value="">—</option>
                        {vendedores.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.first_name || v.username}
                          </option>
                        ))}
                      </Select>
                    </Campo>
                  </div>
                ) : null}
              </>
            ) : null}

            <div className="sm:col-span-12">
              <Campo id="venda-obs" rotulo="Observações" opcional>
                <Textarea
                  name="observacoes"
                  defaultValue={venda?.observacoes ?? ""}
                  rows={3}
                  className="uppercase"
                />
              </Campo>
            </div>

            {editando ? (
              <div className="flex flex-wrap gap-5 sm:col-span-12">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    name="reemissao"
                    value="true"
                    defaultChecked={Boolean(venda?.reemissao)}
                  />
                  Marcar como reemissão
                </label>
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
                  Enviar WhatsApp ao vendedor
                </label>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* Coluna lateral sticky (direita — Resumo da venda em lg+) */}
      <aside className="hidden flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs lg:sticky lg:top-4 lg:flex">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Resumo da venda</h2>
          <Badge tom={faltantes.length === 0 ? "positivo" : "neutro"}>
            {faltantes.length === 0
              ? "Pronto"
              : `${faltantes.length} ${faltantes.length === 1 ? "pendente" : "pendentes"}`}
          </Badge>
        </div>

        {/* Badges de configuração em tempo real */}
        <div className="flex flex-wrap gap-1.5">
          <Badge tom="marca">{semApp ? "Sem APP" : "Via APP"}</Badge>
          <Badge tom={temFixo ? "positivo" : "neutro"}>
            {temFixo ? "Com fixo" : "Sem fixo"}
          </Badge>
          {temFixo && temPortabilidade ? (
            <Badge tom="alerta">
              Portabilidade{numeroFixoPortabilidade ? `: ${numeroFixoPortabilidade}` : ""}
            </Badge>
          ) : null}
          {semApp && geradaOs ? <Badge tom="neutro">O.S. automática</Badge> : null}
        </div>

        {/* Resumo rápido */}
        <dl className="flex flex-col gap-2 border-y border-border py-3 text-xs">
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Cliente</dt>
            <dd className="truncate font-medium text-foreground" title={nome || undefined}>
              {nome.trim() || "—"}
            </dd>
            {cpfCnpj ? (
              <dd className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {cpfCnpj}
              </dd>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">WhatsApp</dt>
            <dd className="font-mono font-medium text-foreground tabular-nums">
              {telefone1 || "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Plano</dt>
            <dd className="truncate font-medium text-foreground">
              {planoSelecionado?.nome || (semApp ? "Não selecionado" : "Definido no APP")}
            </dd>
          </div>
        </dl>

        {/* Checklist de obrigatórios */}
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Campos obrigatórios
          </p>
          <ul className="flex flex-col gap-1 text-xs">
            {checklist.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "flex items-center gap-1.5",
                  item.ok ? "text-muted-foreground line-through" : "text-foreground",
                )}
              >
                {item.ok ? (
                  <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="truncate">{item.rotulo}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* CTAs principais */}
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <Button type="submit" disabled={enviando} className="w-full">
            {enviando ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Salvando…
              </>
            ) : editando ? (
              "Salvar alterações"
            ) : (
              "Registrar venda"
            )}
          </Button>
          <Button asChild variante="contorno" disabled={enviando} onClick={onResetar} className="w-full">
            <Link href={`/t/${slug}/vendas`}>Cancelar</Link>
          </Button>
        </div>
      </aside>

      {/* Barra compacta no rodapé para Mobile (< lg) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-border bg-card/95 px-4 py-2.5 backdrop-blur-xs lg:hidden">
        <Button asChild variante="contorno" tamanho="pequeno" disabled={enviando} onClick={onResetar}>
          <Link href={`/t/${slug}/vendas`}>Cancelar</Link>
        </Button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {faltantes.length === 0 ? "Pronto" : `${faltantes.length} pend.`}
          </span>
          <Button type="submit" tamanho="pequeno" disabled={enviando}>
            {enviando ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Salvando…
              </>
            ) : editando ? (
              "Salvar alterações"
            ) : (
              "Registrar venda"
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
