"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState, type ReactNode } from "react";

import { ModalLigar } from "@/components/auditoria/modal-ligar";
import { ModalPedidoAjudaGc } from "@/components/auditoria/modal-pedido-ajuda-gc";
import { ModalSemSlot } from "@/components/auditoria/modal-sem-slot";
import {
  BadgeStatus,
  CLASSE_SELECT_FORM,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  alocarAuditoria,
  consultarBiometriaBrPronto,
  enviarResumoPlanoWhatsapp,
  finalizarAuditoria,
  liberarAuditoria,
  salvarScriptAuditoria,
  sincronizarLigacaoIndividual,
} from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarDataHora,
  formatarDuracao,
  nomeStatusTratamento,
  type LigacaoHistorico,
  type VendaFilaAuditoria,
} from "@/lib/auditoria-modelos";
import {
  nomeDaFormaDePagamento,
  nomeDoPlano,
  type VendaResumo,
} from "@/lib/vendas-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  venda: VendaResumo & VendaFilaAuditoria;
  ligacoes: LigacaoHistorico[];
};

const ABAS_SCRIPT = [
  { id: "identidade", rotulo: "1. Identidade" },
  { id: "contato", rotulo: "2. Contato" },
  { id: "endereco", rotulo: "3. Endereço" },
  { id: "oferta", rotulo: "4. Oferta & Pagto" },
  { id: "finalizacao", rotulo: "5. Finalização" },
  { id: "retorno", rotulo: "6. Retorno" },
] as const;

function CampoLeitura({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{rotulo}</dt>
      <dd className="mt-1 text-sm">{valor || "—"}</dd>
    </div>
  );
}

export function PainelVendaAuditoria({ slug, venda, ligacoes }: Props) {
  const searchParams = useSearchParams();
  const [aba, setAba] = useState<(typeof ABAS_SCRIPT)[number]["id"]>("identidade");
  const [estadoAlocar, acaoAlocar, pendAlocar] = useActionState(alocarAuditoria, ACAO_INICIAL);
  const [estadoLiberar, acaoLiberar, pendLiberar] = useActionState(liberarAuditoria, ACAO_INICIAL);
  const [estadoFinal, acaoFinal, pendFinal] = useActionState(finalizarAuditoria, ACAO_INICIAL);
  const [estadoScript, acaoScript, pendScript] = useActionState(salvarScriptAuditoria, ACAO_INICIAL);
  const [estadoResumo, acaoResumo, pendResumo] = useActionState(
    enviarResumoPlanoWhatsapp,
    ACAO_INICIAL,
  );
  const [estadoBio, acaoBio, pendBio] = useActionState(consultarBiometriaBrPronto, ACAO_INICIAL);
  const [estadoSyncLig, acaoSyncLig, pendSyncLig] = useActionState(
    sincronizarLigacaoIndividual,
    ACAO_INICIAL,
  );
  const [os, setOs] = useState(venda.ordem_servico ?? "");
  const [obs, setObs] = useState(venda.observacoes ?? "");
  const [dataAg, setDataAg] = useState(venda.data_agendamento ?? "");
  const [periodoAg, setPeriodoAg] = useState(venda.periodo_agendamento ?? "");
  const [cep, setCep] = useState(venda.cep ?? "");
  const [logradouro, setLogradouro] = useState(venda.logradouro ?? "");
  const [bairro, setBairro] = useState(venda.bairro ?? "");
  const [cidade, setCidade] = useState(venda.cidade ?? "");
  const [estadoUf, setEstadoUf] = useState(venda.estado ?? "");
  const [modalLigar, setModalLigar] = useState(false);
  const [modalSemSlot, setModalSemSlot] = useState(false);
  const [modalAjuda, setModalAjuda] = useState(false);

  useEffect(() => {
    if (searchParams.get("ajuda") === "1") setModalAjuda(true);
  }, [searchParams]);

  const statusNome = (nomeStatusTratamento(venda) || "").toUpperCase();
  const cadastrada = statusNome.includes("CADASTRADA");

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
      if (dados.logradouro) setLogradouro(dados.logradouro);
      if (dados.bairro) setBairro(dados.bairro);
      if (dados.localidade) setCidade(dados.localidade);
      if (dados.uf) setEstadoUf(dados.uf);
    } catch {
      /* ViaCEP indisponível — usuário preenche manual */
    }
  }

  const erro =
    estadoAlocar.erro ||
    estadoLiberar.erro ||
    estadoFinal.erro ||
    estadoScript.erro ||
    estadoResumo.erro ||
    estadoBio.erro ||
    estadoSyncLig.erro;
  const ok =
    estadoAlocar.ok ||
    estadoLiberar.ok ||
    estadoFinal.ok ||
    estadoScript.ok ||
    estadoResumo.ok ||
    estadoBio.ok ||
    estadoSyncLig.ok;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          <Link href={`/t/${slug}/auditoria`} className="hover:underline">
            ← Voltar à fila
          </Link>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="flex h-control-compact items-center text-lg font-semibold tracking-tight">
            Auditoria #{venda.id}
          </h1>
          <BadgeStatus>{nomeStatusTratamento(venda)}</BadgeStatus>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <form action={acaoAlocar}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button type="submit" tamanho="pequeno" disabled={pendAlocar}>
                {pendAlocar ? "Alocando…" : "Alocar / Auditar"}
              </Button>
            </form>
            <form action={acaoLiberar}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendLiberar}>
                {pendLiberar ? "Liberando…" : "Sair / Liberar"}
              </Button>
            </form>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setModalLigar(true)}
            >
              Ligar e gravar
            </Button>
            <form action={acaoResumo}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendResumo}>
                {pendResumo ? "Enviando…" : "Enviar resumo WhatsApp"}
              </Button>
            </form>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setModalAjuda(true)}
            >
              Ajuda GC
            </Button>
            {cadastrada ? (
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() => setModalSemSlot(true)}
              >
                Sem SLOT
              </Button>
            ) : null}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {venda.cliente_nome_razao_social || "Cliente"}
          {venda.auditor_atual_nome ? ` · auditor: ${venda.auditor_atual_nome}` : ""}
        </p>
      </div>

      {erro ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          {erro}
        </p>
      ) : null}
      {ok ? (
        <p role="status" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
          Ação concluída.
        </p>
      ) : null}

      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Script de auditoria">
        {ABAS_SCRIPT.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setAba(item.id)}
            className={cn(
              "inline-flex h-control-compact shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap",
              aba === item.id
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.rotulo}
          </button>
        ))}
      </nav>

      <form action={acaoScript} className="flex w-full flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />

        {aba === "identidade" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Nome / Razão social</span>
                <Input
                  name="cliente_nome_razao_social"
                  defaultValue={venda.cliente_nome_razao_social ?? ""}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">CPF/CNPJ</span>
                <Input name="cliente_cpf_cnpj" defaultValue={venda.cliente_cpf_cnpj ?? ""} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Nome da mãe</span>
                <Input name="nome_mae" defaultValue={venda.nome_mae ?? ""} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Data de nascimento</span>
                <Input
                  type="date"
                  name="data_nascimento"
                  defaultValue={venda.data_nascimento ?? ""}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 p-3">
              <span className="text-sm text-muted-foreground">
                Biometria:{" "}
                {venda.biometria_aprovada === true
                  ? "APROVADA"
                  : venda.biometria_aprovada === false
                    ? "NÃO aprovada"
                    : "não consultada"}
                {venda.biometria_data_apta ? ` · apta ${venda.biometria_data_apta}` : ""}
              </span>
              <Button
                type="submit"
                formAction={acaoBio}
                tamanho="pequeno"
                variante="contorno"
                disabled={pendBio}
              >
                {pendBio ? "Consultando…" : "Checar / listar biometria Br Pronto"}
              </Button>
              {estadoBio.detalhe ? (
                <span className="text-sm text-muted-foreground">{estadoBio.detalhe}</span>
              ) : null}
            </div>
          </div>
        ) : null}

        {aba === "contato" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Telefone 1 (WhatsApp)</span>
              <Input name="telefone1" defaultValue={venda.telefone1 ?? ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Telefone 2</span>
              <Input name="telefone2" defaultValue={venda.telefone2 ?? ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">E-mail</span>
              <Input name="cliente_email" defaultValue={venda.cliente_email ?? ""} />
            </label>
          </div>
        ) : null}

        {aba === "endereco" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-wrap gap-3 text-sm sm:col-span-2">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" name="check_fibra" className="size-4" />
                Fibra disponível
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" name="check_viabilidade" className="size-4" />
                Viabilidade OK
              </label>
            </div>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">CEP</span>
              <div className="flex gap-2">
                <Input
                  name="cep"
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  onBlur={() => void buscarViaCep()}
                />
                <Button type="button" variante="contorno" tamanho="pequeno" onClick={() => void buscarViaCep()}>
                  ViaCEP
                </Button>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Logradouro</span>
              <Input
                name="logradouro"
                value={logradouro}
                onChange={(e) => setLogradouro(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Número</span>
              <Input name="numero_residencia" defaultValue={venda.numero_residencia ?? ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Complemento</span>
              <Input name="complemento" defaultValue={venda.complemento ?? ""} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Bairro</span>
              <Input name="bairro" value={bairro} onChange={(e) => setBairro(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Cidade</span>
              <Input name="cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">UF</span>
              <Input
                name="estado"
                value={estadoUf}
                onChange={(e) => setEstadoUf(e.target.value)}
                maxLength={2}
              />
            </label>
          </div>
        ) : null}

        {aba === "oferta" ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <CampoLeitura rotulo="Plano" valor={nomeDoPlano(venda)} />
            <CampoLeitura rotulo="Forma de pagamento" valor={nomeDaFormaDePagamento(venda)} />
            <CampoLeitura rotulo="Vendedor" valor={venda.vendedor_nome} />
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Plano e pagamento são catálogos — ajuste na tela da venda se necessário.
            </p>
          </dl>
        ) : null}

        {aba === "finalizacao" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Observações</span>
              <textarea
                name="observacoes"
                defaultValue={venda.observacoes ?? ""}
                rows={4}
                className="rounded-md border border-input bg-card px-3 py-2 text-sm"
              />
            </label>
          </div>
        ) : null}

        {aba === "retorno" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">O.S.</span>
              <Input
                name="ordem_servico"
                value={os}
                onChange={(e) => setOs(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Data agendamento</span>
              <Input
                type="date"
                name="data_agendamento"
                value={dataAg}
                onChange={(e) => setDataAg(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Turno</span>
              <select
                name="periodo_agendamento"
                value={periodoAg}
                onChange={(e) => setPeriodoAg(e.target.value)}
                className={CLASSE_SELECT_FORM}
              >
                <option value="">—</option>
                <option value="MANHA">Manhã</option>
                <option value="TARDE">Tarde</option>
              </select>
            </label>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variante="contorno" disabled={pendScript}>
            {pendScript ? "Salvando…" : "Salvar etapa"}
          </Button>
          {aba !== "retorno" ? (
            <Button
              type="button"
              onClick={() => {
                const idx = ABAS_SCRIPT.findIndex((a) => a.id === aba);
                const prox = ABAS_SCRIPT[idx + 1];
                if (prox) setAba(prox.id);
              }}
            >
              Próximo
            </Button>
          ) : null}
        </div>
      </form>

      <form action={acaoFinal} className="flex w-full flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <h2 className="text-base font-semibold">Finalizar auditoria</h2>
        <p className="text-sm text-muted-foreground">
          Rodapé legado: Reprovar / Pendenciar · Só auditar · Aprovar e cadastrar.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">O.S. (obrigatória se cadastrar)</span>
            <Input name="ordem_servico" value={os} onChange={(e) => setOs(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data agendamento</span>
            <Input
              type="date"
              name="data_agendamento"
              value={dataAg}
              onChange={(e) => setDataAg(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Turno</span>
            <select
              name="periodo_agendamento"
              value={periodoAg}
              onChange={(e) => setPeriodoAg(e.target.value)}
              className={CLASSE_SELECT_FORM}
            >
              <option value="">—</option>
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="text-muted-foreground">Observação</span>
            <textarea
              name="observacoes"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={3}
              className="rounded-md border border-input bg-card px-3 py-2 text-sm"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="status" value="REPROVADA" variante="perigo" disabled={pendFinal}>
            Reprovar
          </Button>
          <Button type="submit" name="status" value="PENDENTE" variante="contorno" disabled={pendFinal}>
            Pendenciar
          </Button>
          <Button type="submit" name="status" value="AUDITADA" variante="contorno" disabled={pendFinal}>
            Só auditar
          </Button>
          <Button type="submit" name="status" value="CADASTRADA" disabled={pendFinal}>
            {pendFinal ? "Finalizando…" : "Aprovar e cadastrar"}
          </Button>
        </div>
      </form>

      <section className="w-full rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Ligações / gravações</h2>
        {ligacoes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nenhuma ligação registrada.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {ligacoes.map((lig) => {
              const url = lig.link_gravacao_onedrive || lig.link_gravacao_provedor;
              return (
                <li
                  key={lig.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span>
                    {formatarDataHora(lig.criado_em)} · {lig.status || "—"} ·{" "}
                    {formatarDuracao(lig.duracao_segundos)}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium hover:underline"
                      >
                        Ouvir
                      </a>
                    ) : (
                      <form action={acaoSyncLig}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="ligacao_id" value={lig.id} />
                        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendSyncLig}>
                          Sync gravação
                        </Button>
                      </form>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ModalLigar
        slug={slug}
        vendaId={venda.id}
        telefone1={venda.telefone1}
        telefone2={venda.telefone2}
        aberto={modalLigar}
        onFechar={() => setModalLigar(false)}
      />
      <ModalSemSlot
        slug={slug}
        vendaId={venda.id}
        uf={venda.estado}
        telefone={venda.telefone1 || venda.telefone2}
        aberto={modalSemSlot}
        onFechar={() => setModalSemSlot(false)}
      />
      <ModalPedidoAjudaGc
        slug={slug}
        vendaId={venda.id}
        aberto={modalAjuda}
        onFechar={() => setModalAjuda(false)}
      />
    </div>
  );
}
