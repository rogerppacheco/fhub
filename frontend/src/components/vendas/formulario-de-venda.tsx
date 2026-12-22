"use client";

import { ArrowLeftRight, LoaderCircle, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, type ReactNode } from "react";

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

type PassoWizard = "canal" | "detalhe";

function OpcaoCard({
  selecionado,
  titulo,
  descricao,
  onSelect,
}: {
  selecionado: boolean;
  titulo: string;
  descricao: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selecionado}
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-1 rounded-xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
        selecionado
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
      )}
    >
      <span className="text-sm font-semibold text-foreground">{titulo}</span>
      <span className="text-xs leading-5">{descricao}</span>
    </button>
  );
}

function GrupoOpcoes({
  rotulo,
  children,
}: {
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="grid gap-2 sm:grid-cols-2">
      {children}
    </div>
  );
}

/**
 * Wrapper responsável por garantir reset completo no fluxo "+ Nova venda" mesmo quando o
 * Next.js 16 (`cacheComponents: true`) mantém o segmento preservado em `<Activity mode="hidden">`.
 * No React 19, o cleanup de `useEffect` roda quando `<Activity>` oculta o segmento: incrementar
 * `resetKey` desmonta e remonta o formulário interno (zerando wizard, `useActionState` e inputs).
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
  const [formaEntrada, setFormaEntrada] = useState<"APP" | "SEM_APP">(
    (venda?.forma_entrada || formaEntradaInicial || "APP").toUpperCase() === "SEM_APP"
      ? "SEM_APP"
      : "APP",
  );
  const [temFixo, setTemFixo] = useState(Boolean(venda?.tem_fixo));
  const [geradaOs, setGeradaOs] = useState(Boolean(venda?.gerada_os_automatica));
  const [passoWizard, setPassoWizard] = useState<PassoWizard>("canal");
  const [canalEscolhido, setCanalEscolhido] = useState(editando);
  const [cep, setCep] = useState(venda?.cep ?? "");
  const [logradouro, setLogradouro] = useState(venda?.logradouro ?? "");
  const [bairro, setBairro] = useState(venda?.bairro ?? "");
  const [cidade, setCidade] = useState(venda?.cidade ?? "");
  const [estadoUf, setEstadoUf] = useState(venda?.estado ?? "");
  const [mostrarRep, setMostrarRep] = useState(
    (venda?.cliente_cpf_cnpj || "").replace(/\D/g, "").length === 14,
  );
  const [wizardOk, setWizardOk] = useState(editando);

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

  async function buscarViaCep() {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const dados = (await r.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (dados.erro) return;
      if (dados.logradouro) setLogradouro(dados.logradouro.toUpperCase());
      if (dados.bairro) setBairro(dados.bairro.toUpperCase());
      if (dados.localidade) setCidade(dados.localidade.toUpperCase());
      if (dados.uf) setEstadoUf(dados.uf.toUpperCase());
    } catch {
      /* usuário preenche manual */
    }
  }

  const planosAtivos = planos.filter((p) => p.ativo !== false);
  const formasAtivas = formas.filter((f) => f.ativo !== false);
  const valor = (campo: string, fallback = "") =>
    estado.valores?.[campo] ?? fallback;

  if (!wizardOk) {
    return (
      <div className="flex max-w-lg flex-col gap-5 rounded-2xl border border-border bg-card p-5">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Passo {passoWizard === "canal" ? "1" : "2"} de 2
          </p>
          <h2 className="mt-1 text-base font-semibold">Origem da venda</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {passoWizard === "canal"
              ? "Escolha como esta venda entra no CRM para avançar."
              : formaEntrada === "APP"
                ? "O cliente tem telefone fixo nesta venda?"
                : "A O.S. será gerada automaticamente?"}
          </p>
        </div>

        {passoWizard === "canal" ? (
          <GrupoOpcoes rotulo="Canal da venda">
            <OpcaoCard
              selecionado={formaEntrada === "APP" && canalEscolhido}
              titulo="Via APP"
              descricao="Cadastro rápido pelo fluxo do aplicativo. Plano e pagamento entram depois."
              onSelect={() => {
                setFormaEntrada("APP");
                setCanalEscolhido(true);
                setGeradaOs(false);
                setPassoWizard("detalhe");
              }}
            />
            <OpcaoCard
              selecionado={formaEntrada === "SEM_APP" && canalEscolhido}
              titulo="Sem APP"
              descricao="Cadastro completo no CRM, com endereço, plano e pagamento."
              onSelect={() => {
                setFormaEntrada("SEM_APP");
                setCanalEscolhido(true);
                setTemFixo(false);
                setPassoWizard("detalhe");
              }}
            />
          </GrupoOpcoes>
        ) : formaEntrada === "APP" ? (
          <GrupoOpcoes rotulo="Telefone fixo">
            <OpcaoCard
              selecionado={temFixo}
              titulo="Tem fixo"
              descricao="A venda inclui telefone fixo do cliente."
              onSelect={() => {
                setTemFixo(true);
                setWizardOk(true);
              }}
            />
            <OpcaoCard
              selecionado={!temFixo}
              titulo="Sem fixo"
              descricao="Somente telefones móveis / WhatsApp."
              onSelect={() => {
                setTemFixo(false);
                setWizardOk(true);
              }}
            />
          </GrupoOpcoes>
        ) : (
          <GrupoOpcoes rotulo="Geração de O.S.">
            <OpcaoCard
              selecionado={geradaOs}
              titulo="Gerada O.S. automática"
              descricao="A ordem de serviço nasce automaticamente no fluxo."
              onSelect={() => {
                setGeradaOs(true);
                setWizardOk(true);
              }}
            />
            <OpcaoCard
              selecionado={!geradaOs}
              titulo="Sem O.S. automática"
              descricao="A O.S. será informada ou tratada depois."
              onSelect={() => {
                setGeradaOs(false);
                setWizardOk(true);
              }}
            />
          </GrupoOpcoes>
        )}

        <div className="flex flex-wrap justify-between gap-2">
          {passoWizard === "detalhe" ? (
            <Button
              type="button"
              variante="contorno"
              onClick={() => {
                setPassoWizard("canal");
              }}
            >
              Voltar
            </Button>
          ) : (
            <Button asChild variante="contorno" onClick={onResetar}>
              <Link href={`/t/${slug}/vendas`}>Cancelar</Link>
            </Button>
          )}
          {passoWizard === "detalhe" ? (
            <Button type="button" onClick={() => setWizardOk(true)}>
              Continuar para o cadastro
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  const semApp = formaEntrada === "SEM_APP";
  const detalheModo = semApp
    ? geradaOs
      ? "O.S. automática"
      : "Sem O.S. automática"
    : temFixo
      ? "Com fixo"
      : "Sem fixo";

  return (
    <form action={acao} noValidate className="flex max-w-3xl flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      {editando ? <input type="hidden" name="venda_id" value={venda!.id} /> : null}
      <input type="hidden" name="forma_entrada" value={formaEntrada} />
      <input type="hidden" name="tem_fixo" value={temFixo ? "true" : "false"} />
      <input type="hidden" name="gerada_os_automatica" value={geradaOs ? "true" : "false"} />

      {!editando ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-xs font-medium text-muted-foreground">Modo:</span>
            <Badge tom="marca">{semApp ? "Sem APP" : "Via APP"}</Badge>
            <Badge tom="neutro">{detalheModo}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => {
                if (semApp) {
                  setFormaEntrada("APP");
                  setGeradaOs(false);
                } else {
                  setFormaEntrada("SEM_APP");
                  setTemFixo(false);
                }
              }}
            >
              <ArrowLeftRight className="size-3.5" aria-hidden="true" />
              Alternar para {semApp ? "Via APP" : "Sem APP"}
            </Button>
            <Button
              type="button"
              tamanho="pequeno"
              variante="discreto"
              onClick={() => {
                setPassoWizard("canal");
                setCanalEscolhido(true);
                setWizardOk(false);
              }}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              Alterar modo
            </Button>
          </div>
        </div>
      ) : null}

      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}
      {estado.ok && editando ? (
        <p role="status" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
          {estado.detalhe || "Venda salva."}
        </p>
      ) : null}

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Cliente</h2>
        <Campo id="venda-cpf" rotulo="CPF/CNPJ" erro={estado.erros?.cliente_cpf_cnpj}>
          <Input
            {...atributosDoCampo("venda-cpf", { erro: estado.erros?.cliente_cpf_cnpj })}
            name="cliente_cpf_cnpj"
            defaultValue={valor(
              "cliente_cpf_cnpj",
              venda?.cliente_cpf_cnpj ?? prefill?.cliente_cpf_cnpj ?? "",
            )}
            inputMode="numeric"
            maxLength={18}
            required
            onChange={(e) => setMostrarRep(e.target.value.replace(/\D/g, "").length === 14)}
          />
        </Campo>
        <Campo
          id="venda-nome"
          rotulo="Nome / razão social"
          erro={estado.erros?.cliente_nome_razao_social}
        >
          <Input
            {...atributosDoCampo("venda-nome", { erro: estado.erros?.cliente_nome_razao_social })}
            name="cliente_nome_razao_social"
            defaultValue={valor(
              "cliente_nome_razao_social",
              venda?.cliente_nome_razao_social ?? prefill?.cliente_nome_razao_social ?? "",
            )}
            maxLength={255}
            required
            className="uppercase"
          />
        </Campo>
        {semApp ? (
          <>
            <Campo id="venda-mae" rotulo="Nome da mãe" opcional erro={estado.erros?.nome_mae}>
              <Input
                name="nome_mae"
                defaultValue={valor("nome_mae", venda?.nome_mae ?? "")}
                className="uppercase"
              />
            </Campo>
            <Campo
              id="venda-nasc"
              rotulo="Data de nascimento"
              opcional
              erro={estado.erros?.data_nascimento}
            >
              <Input
                type="date"
                name="data_nascimento"
                defaultValue={valor("data_nascimento", venda?.data_nascimento ?? "")}
              />
            </Campo>
            <Campo id="venda-email" rotulo="E-mail" erro={estado.erros?.cliente_email}>
              <Input
                type="email"
                name="cliente_email"
                defaultValue={valor(
                  "cliente_email",
                  venda?.cliente_email ?? prefill?.cliente_email ?? "",
                )}
                required={semApp}
              />
            </Campo>
          </>
        ) : (
          <input type="hidden" name="cliente_email" value="" />
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="venda-tel1" rotulo="Telefone 1 (WhatsApp)" erro={estado.erros?.telefone1}>
            <Input
              name="telefone1"
              defaultValue={valor("telefone1", venda?.telefone1 ?? prefill?.telefone1 ?? "")}
              inputMode="tel"
              maxLength={20}
              required
            />
          </Campo>
          <Campo id="venda-tel2" rotulo="Telefone 2" erro={estado.erros?.telefone2}>
            <Input
              name="telefone2"
              defaultValue={valor("telefone2", venda?.telefone2 ?? prefill?.telefone2 ?? "")}
              inputMode="tel"
              maxLength={20}
              required
            />
          </Campo>
        </div>
        {mostrarRep ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo id="venda-cpf-rep" rotulo="CPF representante" erro={estado.erros?.cpf_representante_legal}>
              <Input
                name="cpf_representante_legal"
                defaultValue={valor("cpf_representante_legal", venda?.cpf_representante_legal ?? "")}
                required
              />
            </Campo>
            <Campo id="venda-nome-rep" rotulo="Nome representante" erro={estado.erros?.nome_representante_legal}>
              <Input
                name="nome_representante_legal"
                defaultValue={valor("nome_representante_legal", venda?.nome_representante_legal ?? "")}
                className="uppercase"
                required
              />
            </Campo>
          </div>
        ) : null}
      </section>

      {semApp ? (
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold">Endereço</h2>
          <div className="flex flex-wrap items-end gap-3">
            <Campo id="venda-cep" rotulo="CEP" erro={estado.erros?.cep}>
              <Input
                name="cep"
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                onBlur={buscarViaCep}
                required
              />
            </Campo>
            <Button type="button" variante="contorno" onClick={buscarViaCep}>
              Buscar CEP
            </Button>
          </div>
          <Campo id="venda-log" rotulo="Logradouro" erro={estado.erros?.logradouro}>
            <Input
              name="logradouro"
              value={logradouro}
              onChange={(e) => setLogradouro(e.target.value)}
              required
              className="uppercase"
            />
          </Campo>
          <div className="grid gap-5 sm:grid-cols-3">
            <Campo id="venda-num" rotulo="Número" erro={estado.erros?.numero_residencia}>
              <Input name="numero_residencia" defaultValue={venda?.numero_residencia ?? ""} required />
            </Campo>
            <Campo id="venda-comp" rotulo="Complemento" opcional>
              <Input name="complemento" defaultValue={venda?.complemento ?? ""} className="uppercase" />
            </Campo>
            <Campo id="venda-bairro" rotulo="Bairro" erro={estado.erros?.bairro}>
              <Input
                name="bairro"
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                required
                className="uppercase"
              />
            </Campo>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Campo id="venda-cidade" rotulo="Cidade" erro={estado.erros?.cidade}>
              <Input
                name="cidade"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
                className="uppercase"
              />
            </Campo>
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
            <Campo id="venda-ref" rotulo="Ponto de referência" erro={estado.erros?.ponto_referencia}>
              <Input
                name="ponto_referencia"
                defaultValue={venda?.ponto_referencia ?? ""}
                required
                className="uppercase"
              />
            </Campo>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Comercial</h2>
        {(semApp || editando) && (
          <>
            <Campo id="venda-plano" rotulo="Plano" erro={estado.erros?.plano}>
              <Select name="plano" defaultValue={String(venda?.plano?.id ?? "")} required={semApp}>
                <option value="">Selecione</option>
                {planosAtivos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.operadora_nome ? `${p.operadora_nome} — ` : ""}
                    {p.nome}
                  </option>
                ))}
              </Select>
            </Campo>
            <Campo id="venda-pagto" rotulo="Forma de pagamento" erro={estado.erros?.forma_pagamento}>
              <Select
                name="forma_pagamento"
                defaultValue={String(venda?.forma_pagamento?.id ?? "")}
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
          </>
        )}
        {editando ? (
          <>
            <Campo id="venda-os" rotulo="O.S." opcional>
              <Input name="ordem_servico" defaultValue={venda?.ordem_servico ?? ""} />
            </Campo>
            {statusTratamento.length > 0 ? (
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
            ) : null}
            {statusEsteira.length > 0 ? (
              <Campo id="venda-se" rotulo="Status esteira" opcional>
                <Select name="status_esteira" defaultValue={String(venda?.status_esteira?.id ?? "")}>
                  <option value="">—</option>
                  {statusEsteira.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </Select>
              </Campo>
            ) : null}
            {vendedores.length > 0 ? (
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
            ) : null}
          </>
        ) : null}
        <Campo id="venda-obs" rotulo="Observações" opcional>
          <Textarea name="observacoes" defaultValue={venda?.observacoes ?? ""} rows={3} className="uppercase" />
        </Campo>
        {editando ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="reemissao" value="true" defaultChecked={Boolean(venda?.reemissao)} />
            Marcar como reemissão
          </label>
        ) : null}
        {editando ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
            Enviar WhatsApp ao vendedor
          </label>
        ) : null}
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild variante="contorno" disabled={enviando} onClick={onResetar}>
          <Link href={`/t/${slug}/vendas`}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={enviando}>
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
    </form>
  );
}
