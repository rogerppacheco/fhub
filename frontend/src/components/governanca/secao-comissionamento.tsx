"use client";

import { ChevronDown, FileSpreadsheet, Plus, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BotaoExcluir } from "@/components/governanca/botao-excluir";
import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { SecaoIsencao } from "@/components/governanca/secao-isencao";
import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { BannerFeedbackAcao } from "@/components/ui/banner-feedback-acao";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { mesIsoAtualSP } from "@/lib/datas";
import {
  editarDataLancamentoFinanceiro,
  excluirCampanha,
  excluirCidadeOferta,
  excluirComissaoOperadora,
  excluirFaixaComissao,
  excluirLancamentoFinanceiro,
  importarConfigVendedores,
  importarRegrasFaixa,
  replicarConfigVendedorAno,
  salvarCampanha,
  salvarCidadeOferta,
  salvarComissaoOperadora,
  salvarConfigVendedorMes,
  salvarLancamentoFinanceiro,
  salvarMatrizComissao,
  sincronizarCidadesOferta,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};
const CLASSE_SELECT =
  "h-control-form rounded-md border border-input bg-card px-3 text-sm";
const CLASSE_CELULA =
  "h-8 w-[4.75rem] rounded-md border border-input bg-card px-1.5 text-right text-xs";

const ABAS = [
  { valor: "regras-faixa", rotulo: "Regras por Faixa" },
  { valor: "vendedores", rotulo: "Regras por Vendedor" },
  { valor: "cidades", rotulo: "Cidades Oferta Especial" },
  { valor: "operadora", rotulo: "Recebimento Operadora" },
  { valor: "campanhas", rotulo: "Campanhas" },
  { valor: "lancamentos", rotulo: "Bônus e Descontos" },
  { valor: "isencao", rotulo: "Isenção boleto" },
];

type Registro = Record<string, unknown>;

type Props = {
  slug: string;
  aba: string;
  faixas: Registro[];
  matriz: Registro | null;
  configsVendedor: Registro[];
  cidades: Registro[];
  comissoesOperadora: Registro[];
  campanhas: Registro[];
  lancamentos: Registro[];
  planos: Registro[];
  usuarios: Registro[];
  formas: Registro[];
  mesRef: string;
  isencao: Registro | null;
};

function texto(valor: unknown) {
  return valor == null ? "" : String(valor);
}

function numero(valor: unknown) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function moeda(valor: unknown) {
  return numero(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function valorCampo(valor: unknown) {
  if (valor == null || valor === "") return "";
  return String(valor);
}

function nomePessoa(item: Registro) {
  return texto(item.username || item.nome_completo || item.first_name || item.id);
}

type PlanoMatriz = { id: number; nome: string; operadora_nome?: string };
type LinhaMatriz = {
  chave: string;
  id: number | null;
  perfil: string;
  finalidade: string;
  faixa_nome: string;
  min_vendas: string;
  max_vendas: string;
  vendedor_id: number | null;
  valores: Record<string, { valor_pap: string; valor_cnpj: string }>;
};

export function SecaoComissionamento(props: Props) {
  const aba = ABAS.some((a) => a.valor === props.aba) ? props.aba : "regras-faixa";
  if (aba === "regras-faixa") {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <AbaFaixas {...props} />
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <SubtabsGovernanca slug={props.slug} secao="comissionamento" abas={ABAS} aba={aba} />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {aba === "vendedores" ? <AbaVendedores {...props} /> : null}
        {aba === "cidades" ? <AbaCidades {...props} /> : null}
        {aba === "operadora" ? <AbaOperadora {...props} /> : null}
        {aba === "campanhas" ? <AbaCampanhas {...props} /> : null}
        {aba === "lancamentos" ? <AbaBonusDescontos {...props} /> : null}
        {aba === "isencao" ? <SecaoIsencao slug={props.slug} config={props.isencao} /> : null}
      </div>
    </div>
  );
}

function linhasDaMatriz(matriz: Registro | null, planos: PlanoMatriz[]): LinhaMatriz[] {
  const faixas = Array.isArray(matriz?.faixas) ? (matriz?.faixas as Registro[]) : [];
  return faixas.map((faixa, indice) => {
    const valoresBrutos =
      faixa.valores_por_plano && typeof faixa.valores_por_plano === "object"
        ? (faixa.valores_por_plano as Record<string, { valor_pap?: unknown; valor_cnpj?: unknown }>)
        : {};
    const valores: LinhaMatriz["valores"] = {};
    for (const plano of planos) {
      const atual = valoresBrutos[String(plano.id)] || {};
      valores[String(plano.id)] = {
        valor_pap: valorCampo(atual.valor_pap),
        valor_cnpj: valorCampo(atual.valor_cnpj),
      };
    }
    const max = faixa.max_vendas;
    return {
      chave: faixa.id ? `id-${faixa.id}` : `nova-${indice}`,
      id: faixa.id ? Number(faixa.id) : null,
      perfil: texto(faixa.perfil) || "Vendedor",
      finalidade: texto(faixa.finalidade) || "COMISSAO",
      faixa_nome: texto(faixa.faixa_nome),
      min_vendas: valorCampo(faixa.min_vendas ?? 0),
      max_vendas: max == null || Number(max) === 99999 ? "" : String(max),
      vendedor_id: faixa.vendedor_id ? Number(faixa.vendedor_id) : null,
      valores,
    };
  });
}

function AbaFaixas({ slug, matriz }: Props) {
  const planos = (Array.isArray(matriz?.planos) ? matriz?.planos : []) as PlanoMatriz[];
  const assinatura = JSON.stringify(
    (Array.isArray(matriz?.faixas) ? (matriz?.faixas as Registro[]) : []).map((f) => f.id),
  );
  return <EditorMatriz key={assinatura} slug={slug} matriz={matriz} planos={planos} />;
}

function EditorMatriz({
  slug,
  matriz,
  planos,
}: {
  slug: string;
  matriz: Registro | null;
  planos: PlanoMatriz[];
}) {
  const [linhas, setLinhas] = useState(() => linhasDaMatriz(matriz, planos));
  const [modalImpAberto, setModalImpAberto] = useState(false);
  const [est, acao, pend] = useActionState(async (prev: EstadoGovernanca, fd: FormData) => {
    const res = await salvarMatrizComissao(prev, fd);
    if (res.ok) toast.success(res.detalhe || "Matriz de comissão salva.");
    else if (res.erro) toast.error(res.erro);
    return res;
  }, INICIAL);
  const [imp, acaoImp, pendImp] = useActionState(async (prev: EstadoGovernanca, fd: FormData) => {
    const res = await importarRegrasFaixa(prev, fd);
    if (res.ok) {
      toast.success(res.detalhe || "Regras por faixa importadas.");
      setModalImpAberto(false);
    } else if (res.erro) {
      toast.error(res.erro);
    }
    return res;
  }, INICIAL);
  const [excEst, acaoExc, pendExc] = useActionState(excluirFaixaComissao, INICIAL);

  function atualizar(indice: number, parcial: Partial<LinhaMatriz>) {
    setLinhas((atuais) => atuais.map((linha, i) => (i === indice ? { ...linha, ...parcial } : linha)));
  }

  function atualizarValor(indice: number, planoId: number, campo: "valor_pap" | "valor_cnpj", valor: string) {
    setLinhas((atuais) =>
      atuais.map((linha, i) => {
        if (i !== indice) return linha;
        const chave = String(planoId);
        return {
          ...linha,
          valores: {
            ...linha.valores,
            [chave]: { ...(linha.valores[chave] || { valor_pap: "", valor_cnpj: "" }), [campo]: valor },
          },
        };
      }),
    );
  }

  function novaFaixa() {
    const valores: LinhaMatriz["valores"] = {};
    for (const plano of planos) valores[String(plano.id)] = { valor_pap: "", valor_cnpj: "" };
    setLinhas((atuais) => [
      ...atuais,
      {
        chave: `nova-${Date.now()}`,
        id: null,
        perfil: "Vendedor",
        finalidade: "COMISSAO",
        faixa_nome: "Nova faixa",
        min_vendas: "0",
        max_vendas: "",
        vendedor_id: null,
        valores,
      },
    ]);
  }

  const payload = linhas.map((linha) => {
    const valores_por_plano: Record<string, { valor_pap: number | null; valor_cnpj: number | null }> = {};
    for (const plano of planos) {
      const atual = linha.valores[String(plano.id)] || { valor_pap: "", valor_cnpj: "" };
      valores_por_plano[String(plano.id)] = {
        valor_pap: atual.valor_pap === "" ? null : Number(atual.valor_pap),
        valor_cnpj: atual.valor_cnpj === "" ? null : Number(atual.valor_cnpj),
      };
    }
    return {
      id: linha.id,
      perfil: linha.perfil,
      finalidade: linha.finalidade,
      faixa_nome: linha.faixa_nome,
      min_vendas: Number(linha.min_vendas || 0),
      max_vendas: linha.max_vendas === "" ? 99999 : Number(linha.max_vendas),
      vendedor: linha.vendedor_id,
      valores_por_plano,
    };
  });

  if (!matriz) {
    return <p className="text-sm text-muted-foreground">Matriz de comissão indisponível.</p>;
  }

  const acoesMatriz = (
    <>
      <form action={acao} className="inline-flex">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="faixas_json" value={JSON.stringify(payload)} />
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar matriz"}
        </Button>
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" tamanho="pequeno" variante="contorno">
            Ações
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={novaFaixa}>
            <Plus aria-hidden="true" />
            Nova faixa
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setModalImpAberto(true)}>
            <Upload aria-hidden="true" />
            Importar Excel/CSV…
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/t/${slug}/governanca/exportar-comissao?tipo=faixas`}>
              <FileSpreadsheet aria-hidden="true" />
              Exportar Excel
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <SubtabsGovernanca
        slug={slug}
        secao="comissionamento"
        abas={ABAS}
        aba="regras-faixa"
        acoes={acoesMatriz}
      />

      {est.erro || imp.erro ? (
        <div className="shrink-0">
          <MensagemEstado {...est} />
          <MensagemEstado {...imp} />
        </div>
      ) : null}
      <BannerFeedbackAcao estado={excEst} mensagemSucessoPadrao="Faixa excluída." />

      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th rowSpan={2} className="sticky left-0 z-20 min-w-28">
                Perfil
              </Th>
              <Th rowSpan={2} className="min-w-32">
                Finalidade
              </Th>
              <Th rowSpan={2} className="sticky left-28 z-20 min-w-32">
                Faixa
              </Th>
              <Th rowSpan={2}>Mín.</Th>
              <Th rowSpan={2}>Máx.</Th>
              {planos.map((plano) => (
                <Th key={plano.id} colSpan={2} className="text-center">
                  {plano.nome}
                  {plano.operadora_nome ? (
                    <span className="block font-normal normal-case">{plano.operadora_nome}</span>
                  ) : null}
                </Th>
              ))}
              <Th rowSpan={2}>Ações</Th>
            </tr>
            <tr>
              {planos.flatMap((plano) => [
                <Th key={`${plano.id}-pap`} className="text-center">
                  PAP
                </Th>,
                <Th key={`${plano.id}-cnpj`} className="text-center">
                  CNPJ
                </Th>,
              ])}
            </tr>
          </CabecalhoTabela>
          <tbody>
            {linhas.length === 0 ? (
              <LinhaTabela>
                <Td colSpan={6 + planos.length * 2} className="text-muted-foreground">
                  Nenhuma faixa cadastrada.
                </Td>
              </LinhaTabela>
            ) : null}
            {linhas.map((linha, indice) => (
              <LinhaTabela key={linha.chave}>
                <Td className="sticky left-0 z-10 bg-card">
                  <select
                    className={CLASSE_SELECT}
                    value={linha.perfil}
                    onChange={(e) => atualizar(indice, { perfil: e.target.value })}
                  >
                    <option value="Vendedor">Vendedor</option>
                    <option value="Supervisor">Supervisor</option>
                  </select>
                </Td>
                <Td>
                  <select
                    className={CLASSE_SELECT}
                    value={linha.finalidade}
                    onChange={(e) => atualizar(indice, { finalidade: e.target.value })}
                  >
                    <option value="COMISSAO">Comissão</option>
                    <option value="ADIANTAMENTO">Adiantamento</option>
                  </select>
                </Td>
                <Td className="sticky left-28 z-10 bg-card">
                  <Input
                    value={linha.faixa_nome}
                    onChange={(e) => atualizar(indice, { faixa_nome: e.target.value })}
                    placeholder="Ex: Faixa 1"
                  />
                </Td>
                <Td>
                  <Input
                    type="number"
                    min={0}
                    className="w-20"
                    value={linha.min_vendas}
                    onChange={(e) => atualizar(indice, { min_vendas: e.target.value })}
                  />
                </Td>
                <Td>
                  <Input
                    type="number"
                    min={0}
                    className="w-20"
                    value={linha.max_vendas}
                    placeholder="∞"
                    title="Vazio significa sem teto"
                    onChange={(e) => atualizar(indice, { max_vendas: e.target.value })}
                  />
                </Td>
                {planos.flatMap((plano) => {
                  const atual = linha.valores[String(plano.id)] || { valor_pap: "", valor_cnpj: "" };
                  return [
                    <Td key={`${linha.chave}-${plano.id}-pap`}>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        className={CLASSE_CELULA}
                        value={atual.valor_pap}
                        placeholder="0,00"
                        title={`PAP — ${plano.nome}`}
                        onChange={(e) => atualizarValor(indice, plano.id, "valor_pap", e.target.value)}
                      />
                    </Td>,
                    <Td key={`${linha.chave}-${plano.id}-cnpj`}>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        className={CLASSE_CELULA}
                        value={atual.valor_cnpj}
                        placeholder="0,00"
                        title={`CNPJ — ${plano.nome}`}
                        onChange={(e) => atualizarValor(indice, plano.id, "valor_cnpj", e.target.value)}
                      />
                    </Td>,
                  ];
                })}
                <Td>
                  {linha.id ? (
                    <BotaoExcluir
                      slug={slug}
                      id={linha.id}
                      action={acaoExc}
                      pendente={pendExc}
                      titulo="Excluir faixa"
                      aviso="Esta faixa será removida da matriz de comissão."
                    />
                  ) : (
                    <Button
                      type="button"
                      tamanho="pequeno"
                      variante="contorno"
                      onClick={() => setLinhas((atuais) => atuais.filter((_, i) => i !== indice))}
                    >
                      Remover
                    </Button>
                  )}
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      <ModalPadrao
        aberto={modalImpAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendImp) setModalImpAberto(false);
        }}
        titulo="Importar regras por faixa"
        subtitulo="Selecione uma planilha .xlsx ou .csv com as faixas de comissionamento."
        rotuloAcao={pendImp ? "Importando…" : "Importar"}
        loading={pendImp}
        formId="form-importar-faixas"
      >
        <form id="form-importar-faixas" action={acaoImp} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input
            type="file"
            name="arquivo"
            accept=".xlsx,.csv"
            className="w-full rounded-md border border-input bg-card px-2.5 py-2 text-xs"
            required
          />
          <MensagemEstado {...imp} />
        </form>
      </ModalPadrao>
    </div>
  );
}

type ValorPlanoVendedor = {
  plano_id: number;
  plano_nome: string;
  plano_ativo?: boolean;
  operadora_nome?: string | null;
  valor_pap: string;
  valor_cnpj: string;
};

function valoresIniciais(config: Registro | undefined, planos: Registro[]): ValorPlanoVendedor[] {
  const salvos = Array.isArray(config?.valores_por_plano)
    ? (config?.valores_por_plano as Registro[])
    : [];
  if (salvos.length) {
    return salvos.map((item) => ({
      plano_id: Number(item.plano_id),
      plano_nome: texto(item.plano_nome),
      plano_ativo: item.plano_ativo !== false,
      operadora_nome: item.operadora_nome ? texto(item.operadora_nome) : null,
      valor_pap: valorCampo(item.valor_pap),
      valor_cnpj: valorCampo(item.valor_cnpj),
    }));
  }
  return planos
    .filter((plano) => plano.ativo !== false)
    .map((plano) => ({
      plano_id: Number(plano.id),
      plano_nome: texto(plano.nome),
      plano_ativo: true,
      operadora_nome: plano.operadora_nome ? texto(plano.operadora_nome) : null,
      valor_pap: "",
      valor_cnpj: "",
    }));
}

function AbaVendedores({ slug, configsVendedor, planos, mesRef }: Props) {
  const [usuario, setUsuario] = useState("");
  const [imp, acaoImp, pendImp] = useActionState(importarConfigVendedores, INICIAL);
  const selecionado = configsVendedor.find(
    (item) => String(item.usuario_id ?? item.usuario ?? "") === usuario,
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Regras por Vendedor</h3>
          <p className="text-xs text-muted-foreground">
            Selecione o mês e o vendedor. O perfil de comissão é definido no cadastro do usuário.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs">
            Mês de referência
            <Input
              type="month"
              defaultValue={mesRef}
              onChange={(e) => {
                const valor = e.target.value;
                if (!valor) return;
                window.location.href = `/t/${slug}/governanca?secao=comissionamento&aba=vendedores&ref=${valor}`;
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Vendedor
            <select
              className={`${CLASSE_SELECT} min-w-48`}
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
            >
              <option value="">Selecione um vendedor</option>
              {configsVendedor.map((item) => {
                const id = String(item.usuario_id ?? item.usuario ?? "");
                return (
                  <option key={id} value={id}>
                    {texto(item.username) || `ID ${id}`}
                  </option>
                );
              })}
            </select>
          </label>
          <form action={acaoImp} className="flex items-end gap-2">
            <input type="hidden" name="slug" value={slug} />
            <input type="file" name="arquivo" accept=".xlsx,.csv" className="max-w-44 text-xs" required />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendImp}>
              {pendImp ? "Importando…" : "Importar"}
            </Button>
          </form>
          <Button asChild tamanho="pequeno" variante="contorno">
            <Link href={`/t/${slug}/governanca/exportar-comissao?tipo=vendedores`}>Exportar</Link>
          </Button>
        </div>
      </div>
      <MensagemEstado {...imp} />
      {selecionado && usuario ? (
        <FormularioVendedor
          key={`${usuario}-${mesRef}-${texto(selecionado.id)}`}
          slug={slug}
          usuario={usuario}
          config={selecionado}
          planos={planos}
          mesRef={mesRef}
        />
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">Selecione um vendedor.</p>
      )}
    </div>
  );
}

function FormularioVendedor({
  slug,
  usuario,
  config,
  planos,
  mesRef,
}: {
  slug: string;
  usuario: string;
  config: Registro;
  planos: Registro[];
  mesRef: string;
}) {
  const [manual, setManual] = useState(Boolean(config.usar_valor_manual));
  const [valores, setValores] = useState(() => valoresIniciais(config, planos));
  const [est, acao, pend] = useActionState(salvarConfigVendedorMes, INICIAL);
  const [rep, acaoRep, pendRep] = useActionState(replicarConfigVendedorAno, INICIAL);
  const [ano, mes] = mesRef.split("-");
  const jsonValores = JSON.stringify(
    valores.map((item) => ({
      plano_id: item.plano_id,
      valor_pap: item.valor_pap === "" ? null : Number(item.valor_pap),
      valor_cnpj: item.valor_cnpj === "" ? null : Number(item.valor_cnpj),
    })),
  );
  const ativos = valores.filter((item) => item.plano_ativo !== false).length;
  const inativos = valores.length - ativos;

  function camposOcultos() {
    return (
      <>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="usuario" value={usuario} />
        <input type="hidden" name="ano" value={ano} />
        <input type="hidden" name="mes" value={String(Number(mes))} />
        <input type="hidden" name="valores_por_plano" value={jsonValores} />
      </>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <h4 className="mb-3 text-sm font-semibold">{texto(config.username) || "Vendedor"}</h4>
      <form action={acao} className="flex flex-col gap-3">
        {camposOcultos()}
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Usar valor manual?
            <select
              name="usar_valor_manual"
              className={CLASSE_SELECT}
              value={manual ? "SIM" : "NAO"}
              onChange={(e) => setManual(e.target.value === "SIM")}
            >
              <option value="NAO">NÃO</option>
              <option value="SIM">SIM</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Desconta Boleto PAP?
            <select
              name="desconta_boleto_pap"
              className={CLASSE_SELECT}
              defaultValue={config.desconta_boleto_pap === false ? "NAO" : "SIM"}
            >
              <option value="SIM">SIM</option>
              <option value="NAO">NÃO</option>
            </select>
          </label>
        </div>
        <p className="text-xs font-medium text-muted-foreground">
          Valores por plano (R$), preenchidos quando o valor manual é SIM.
        </p>
        <p className="text-xs text-muted-foreground">
          Planos ativos do sistema
          {inativos ? ` e ${inativos} inativo(s) com valor já cadastrado neste vendedor` : ""}.
        </p>
        {ativos === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum plano ativo encontrado. Cadastre ou reative planos em Cadastros Gerais.
          </p>
        ) : null}
        <AreaTabela className="max-h-72">
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Plano</Th>
                <Th className="text-right">PAP (R$)</Th>
                <Th className="text-right">CNPJ (R$)</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {valores.map((item) => (
                <LinhaTabela key={item.plano_id} className={item.plano_ativo === false ? "bg-muted/50" : ""}>
                  <Td>
                    {item.plano_nome}
                    {item.operadora_nome ? (
                      <span className="text-xs text-muted-foreground"> ({item.operadora_nome})</span>
                    ) : null}
                    {item.plano_ativo === false ? (
                      <span className="ml-1 text-xs text-muted-foreground">Inativo</span>
                    ) : null}
                  </Td>
                  <Td>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      readOnly={!manual}
                      className={`${CLASSE_CELULA} ml-auto block w-28`}
                      value={manual ? item.valor_pap : item.valor_pap}
                      onChange={(e) =>
                        setValores((atuais) =>
                          atuais.map((atual) =>
                            atual.plano_id === item.plano_id
                              ? { ...atual, valor_pap: e.target.value }
                              : atual,
                          ),
                        )
                      }
                    />
                  </Td>
                  <Td>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      readOnly={!manual}
                      className={`${CLASSE_CELULA} ml-auto block w-28`}
                      value={item.valor_cnpj}
                      onChange={(e) =>
                        setValores((atuais) =>
                          atuais.map((atual) =>
                            atual.plano_id === item.plano_id
                              ? { ...atual, valor_cnpj: e.target.value }
                              : atual,
                          ),
                        )
                      }
                    />
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-sm">
            Desconto Boleto (R$)
            <Input name="desconto_boleto" type="number" step="0.01" defaultValue={valorCampo(config.desconto_boleto)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Desconto Inclusão (R$)
            <Input name="desconto_inclusao" type="number" step="0.01" defaultValue={valorCampo(config.desconto_inclusao)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Desconto Instalação (R$)
            <Input
              name="desconto_instalacao"
              type="number"
              step="0.01"
              defaultValue={valorCampo(config.desconto_instalacao)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Adiant. CNPJ (R$)
            <Input name="adiantar_cnpj" type="number" step="0.01" defaultValue={valorCampo(config.adiantar_cnpj)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" tamanho="pequeno" disabled={pend}>
            {pend ? "Salvando…" : "Salvar regras deste mês"}
          </Button>
          <Button
            type="submit"
            tamanho="pequeno"
            variante="contorno"
            formAction={acaoRep}
            disabled={pendRep}
            title="Copia os valores por plano e o valor manual para os 12 meses do ano vigente."
          >
            {pendRep ? "Replicando…" : "Replicar valores manuais para todo o ano"}
          </Button>
        </div>
        <MensagemEstado {...est} />
        <MensagemEstado {...rep} />
      </form>
    </div>
  );
}

function AbaCidades({ slug, cidades }: Props) {
  const [est, acao, pend] = useActionState(salvarCidadeOferta, INICIAL);
  const [sync, acaoSync, pendSync] = useActionState(sincronizarCidadesOferta, INICIAL);
  const [excEst, acaoExc, pendExc] = useActionState(excluirCidadeOferta, INICIAL);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [edicao, setEdicao] = useState<Registro | null>(null);
  const [uf, setUf] = useState(() => searchParams.get("uf") ?? "");
  const [busca, setBusca] = useState(() => searchParams.get("q") ?? "");

  const atualizarUrl = useCallback(
    (patch: { uf?: string; q?: string }) => {
      if (patch.uf !== undefined) setUf(patch.uf);
      if (patch.q !== undefined) setBusca(patch.q);
      if (typeof window === "undefined") return;
      const sp = new URLSearchParams(window.location.search);
      if (patch.uf !== undefined) {
        if (patch.uf.trim()) sp.set("uf", patch.uf.trim().toUpperCase());
        else sp.delete("uf");
      }
      if (patch.q !== undefined) {
        if (patch.q.trim()) sp.set("q", patch.q.trim());
        else sp.delete("q");
      }
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );
  const filtradas = useMemo(() => {
    const ufNorm = uf.trim().toUpperCase();
    const q = busca.trim().toLowerCase();
    return cidades.filter((cidade) => {
      if (ufNorm && texto(cidade.uf).toUpperCase() !== ufNorm) return false;
      if (q && !texto(cidade.municipio).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cidades, uf, busca]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        Municípios com oferta especial. Vendas nessas cidades usam o valor fixo configurado no plano.
      </p>
      <form
        key={edicao ? String(edicao.id) : "nova"}
        action={acao}
        className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3"
      >
        <input type="hidden" name="slug" value={slug} />
        {edicao ? <input type="hidden" name="id" value={String(edicao.id)} /> : null}
        <label className="flex flex-col gap-1 text-sm">
          UF
          <Input name="uf" maxLength={2} required placeholder="SP" defaultValue={texto(edicao?.uf)} className="w-20 uppercase" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Município
          <Input name="municipio" required placeholder="Campinas" defaultValue={texto(edicao?.municipio)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Ativo
          <select name="ativo" className={CLASSE_SELECT} defaultValue={edicao?.ativo === false ? "0" : "1"}>
            <option value="1">Sim</option>
            <option value="0">Não</option>
          </select>
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar"}
        </Button>
        {edicao ? (
          <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setEdicao(null)}>
            Cancelar
          </Button>
        ) : null}
        <MensagemEstado {...est} />
      </form>
      <form action={acaoSync} className="flex items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendSync} title="Recarregar lista canônica">
          {pendSync ? "Sincronizando…" : "Sincronizar"}
        </Button>
        <MensagemEstado {...sync} />
      </form>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs">
          Filtrar UF
          <Input value={uf} maxLength={2} placeholder="UF" className="w-20 uppercase" onChange={(e) => atualizarUrl({ uf: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          Buscar município
          <Input type="search" value={busca} placeholder="Nome..." onChange={(e) => atualizarUrl({ q: e.target.value })} />
        </label>
        <p className="pb-2 text-xs text-muted-foreground">{filtradas.length} município(s)</p>
      </div>
      <BannerFeedbackAcao estado={excEst} mensagemSucessoPadrao="Município excluído." />
      <AreaTabela className="max-h-[55vh]">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>UF</Th>
              <Th>Município</Th>
              <Th>Ativo</Th>
              <Th>Ações</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {filtradas.map((cidade) => (
              <LinhaTabela key={String(cidade.id)}>
                <Td>{texto(cidade.uf)}</Td>
                <Td>{texto(cidade.municipio)}</Td>
                <Td>{cidade.ativo === false ? "Não" : "Sim"}</Td>
                <Td>
                  <div className="flex gap-2">
                    <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setEdicao(cidade)}>
                      Editar
                    </Button>
                    <BotaoExcluir
                      slug={slug}
                      id={String(cidade.id)}
                      action={acaoExc}
                      pendente={pendExc}
                      titulo="Excluir cidade"
                    />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}

function AbaOperadora({ slug, comissoesOperadora, planos }: Props) {
  const [est, acao, pend] = useActionState(salvarComissaoOperadora, INICIAL);
  const [excEst, acaoExc, pendExc] = useActionState(excluirComissaoOperadora, INICIAL);
  const [edicao, setEdicao] = useState<Registro | null>(null);
  const planosAtivos = planos.filter((plano) => plano.ativo !== false);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Recebimento da operadora</h3>
      <form
        key={edicao ? String(edicao.id) : "nova"}
        action={acao}
        className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3"
      >
        <input type="hidden" name="slug" value={slug} />
        {edicao ? <input type="hidden" name="id" value={String(edicao.id)} /> : null}
        <label className="flex flex-col gap-1 text-sm">
          Plano vendido
          <select name="plano" required className={`${CLASSE_SELECT} min-w-48`} defaultValue={texto(edicao?.plano)}>
            <option value="">Selecione...</option>
            {planosAtivos.map((plano) => (
              <option key={String(plano.id)} value={String(plano.id)}>
                {texto(plano.nome)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Comissão base (R$)
          <Input name="valor_base" type="number" step="0.01" required defaultValue={valorCampo(edicao?.valor_base)} className="w-32" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Bônus transição (R$)
          <Input
            name="bonus_transicao"
            type="number"
            step="0.01"
            defaultValue={valorCampo(edicao?.bonus_transicao) || "0"}
            className="w-32"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Validade do bônus (fim)
          <Input name="data_fim_bonus" type="date" defaultValue={texto(edicao?.data_fim_bonus).slice(0, 10)} />
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar"}
        </Button>
        {edicao ? (
          <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setEdicao(null)}>
            Cancelar
          </Button>
        ) : null}
        <MensagemEstado {...est} />
      </form>
      <BannerFeedbackAcao estado={excEst} mensagemSucessoPadrao="Comissão da operadora excluída." />
      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Plano</Th>
              <Th>Recebimento base</Th>
              <Th>Bônus transição</Th>
              <Th>Validade do bônus</Th>
              <Th>Total recebido</Th>
              <Th>Ações</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {comissoesOperadora.map((item) => (
              <LinhaTabela key={String(item.id)}>
                <Td>{texto(item.plano_nome || item.plano)}</Td>
                <Td>{moeda(item.valor_base)}</Td>
                <Td>{moeda(item.bonus_transicao)}</Td>
                <Td>{texto(item.data_fim_bonus) || "—"}</Td>
                <Td className="font-medium">{moeda(numero(item.valor_base) + numero(item.bonus_transicao))}</Td>
                <Td>
                  <div className="flex gap-2">
                    <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setEdicao(item)}>
                      Editar
                    </Button>
                    <BotaoExcluir slug={slug} id={String(item.id)} action={acaoExc} pendente={pendExc} />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}

type FaixaPremio = { meta: string; valor: string };

function faixasDaCampanha(campanha: Registro | null): FaixaPremio[] {
  const regras = Array.isArray(campanha?.regras_meta) ? (campanha?.regras_meta as Registro[]) : [];
  if (regras.length) {
    return regras.map((regra) => ({ meta: valorCampo(regra.meta), valor: valorCampo(regra.valor_premio) }));
  }
  if (campanha) {
    return [{ meta: valorCampo(campanha.meta_vendas), valor: valorCampo(campanha.valor_premio) }];
  }
  return [{ meta: "", valor: "" }];
}

function idsSelecionados(valor: unknown) {
  return Array.isArray(valor) ? valor.map((item) => Number(item)) : [];
}

function AbaCampanhas({ slug, campanhas, planos, formas }: Props) {
  const [edicao, setEdicao] = useState<Registro | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <FormularioCampanha
        key={edicao ? String(edicao.id) : "nova"}
        slug={slug}
        campanha={edicao}
        planos={planos}
        formas={formas}
        onCancelar={() => setEdicao(null)}
      />
      <ListaCampanhas slug={slug} campanhas={campanhas} onEditar={setEdicao} />
    </div>
  );
}

function FormularioCampanha({
  slug,
  campanha,
  planos,
  formas,
  onCancelar,
}: {
  slug: string;
  campanha: Registro | null;
  planos: Registro[];
  formas: Registro[];
  onCancelar: () => void;
}) {
  const [est, acao, pend] = useActionState(salvarCampanha, INICIAL);
  const [faixas, setFaixas] = useState(() => faixasDaCampanha(campanha));
  const planosSel = new Set(idsSelecionados(campanha?.planos_elegiveis));
  const formasSel = new Set(idsSelecionados(campanha?.formas_pagamento_elegiveis));
  const regrasJson = JSON.stringify(
    faixas
      .filter((faixa) => faixa.meta && faixa.valor)
      .map((faixa) => ({ meta: Number(faixa.meta), valor_premio: Number(faixa.valor) })),
  );

  return (
    <form action={acao} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <h3 className="text-sm font-semibold">{campanha ? "Editar campanha" : "Nova campanha"}</h3>
      <input type="hidden" name="slug" value={slug} />
      {campanha ? <input type="hidden" name="id" value={String(campanha.id)} /> : null}
      <input type="hidden" name="regras_json" value={regrasJson} />
      <div className="grid gap-2 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm md:col-span-1">
          Nome da campanha
          <Input name="nome" required placeholder="Ex: Arrancada Fibra 1GB" defaultValue={texto(campanha?.nome)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Início
          <Input name="data_inicio" type="date" required defaultValue={texto(campanha?.data_inicio).slice(0, 10)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Fim
          <Input name="data_fim" type="date" required defaultValue={texto(campanha?.data_fim).slice(0, 10)} />
        </label>
      </div>
      <div className="rounded-md border border-border p-2">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">Faixas de premiação</p>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            onClick={() => setFaixas((atuais) => [...atuais, { meta: "", valor: "" }])}
          >
            Adicionar faixa
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          {faixas.map((faixa, indice) => (
            <div key={indice} className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs">
                Meta (qtd. vendas)
                <Input
                  type="number"
                  min={1}
                  value={faixa.meta}
                  onChange={(e) =>
                    setFaixas((atuais) =>
                      atuais.map((item, i) => (i === indice ? { ...item, meta: e.target.value } : item)),
                    )
                  }
                  className="w-36"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                Prêmio (R$)
                <Input
                  type="number"
                  step="0.01"
                  value={faixa.valor}
                  onChange={(e) =>
                    setFaixas((atuais) =>
                      atuais.map((item, i) => (i === indice ? { ...item, valor: e.target.value } : item)),
                    )
                  }
                  className="w-36"
                />
              </label>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                onClick={() => setFaixas((atuais) => atuais.filter((_, i) => i !== indice))}
              >
                Remover
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">O sistema paga o prêmio da maior meta atingida.</p>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Critério
          <select name="tipo_meta" className={CLASSE_SELECT} defaultValue={texto(campanha?.tipo_meta) || "LIQUIDA"}>
            <option value="LIQUIDA">Vendas instaladas (líquida)</option>
            <option value="BRUTA">Vendas abertas (bruta)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Status
          <select name="ativo" className={CLASSE_SELECT} defaultValue={campanha?.ativo === false ? "false" : "true"}>
            <option value="true">Ativa</option>
            <option value="false">Inativa</option>
          </select>
        </label>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          Planos válidos
          <select
            name="planos_elegiveis"
            multiple
            className="min-h-28 rounded-md border border-input bg-card px-2 py-1 text-sm"
            defaultValue={[...planosSel].map(String)}
          >
            {planos.map((plano) => (
              <option key={String(plano.id)} value={String(plano.id)}>
                {texto(plano.nome)}
                {plano.ativo === false ? " (inativo)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Formas de pagamento válidas
          <select
            name="formas_pagamento_elegiveis"
            multiple
            className="min-h-28 rounded-md border border-input bg-card px-2 py-1 text-sm"
            defaultValue={[...formasSel].map(String)}
          >
            {formas
              .filter((forma) => forma.ativo !== false)
              .map((forma) => (
                <option key={String(forma.id)} value={String(forma.id)}>
                  {texto(forma.nome)}
                </option>
              ))}
          </select>
        </label>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Canal permitido
            <select name="canal_alvo" className={CLASSE_SELECT} defaultValue={texto(campanha?.canal_alvo) || "TODOS"}>
              <option value="TODOS">Todos os canais</option>
              <option value="PAP">Apenas PAP</option>
              <option value="DIGITAL">Apenas Digital</option>
              <option value="RECEPTIVO">Apenas Receptivo</option>
              <option value="PARCEIRO">Apenas Parceiro</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Observação
            <Input name="regras" placeholder="Opcional" defaultValue={texto(campanha?.regras)} />
          </label>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Use Ctrl para selecionar mais de um plano ou forma de pagamento.</p>
      <div className="flex gap-2">
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar campanha"}
        </Button>
        <MensagemEstado {...est} />
      </div>
    </form>
  );
}

function ListaCampanhas({
  slug,
  campanhas,
  onEditar,
}: {
  slug: string;
  campanhas: Registro[];
  onEditar: (campanha: Registro) => void;
}) {
  const [excEst, acaoExc, pendExc] = useActionState(excluirCampanha, INICIAL);
  return (
    <div className="flex flex-col gap-2">
      <BannerFeedbackAcao estado={excEst} mensagemSucessoPadrao="Campanha excluída." />
      <AreaTabela>
      <TabelaOperacional>
        <CabecalhoTabela>
          <tr>
            <Th>Nome</Th>
            <Th>Período</Th>
            <Th>Faixas de premiação</Th>
            <Th>Regras</Th>
            <Th>Status</Th>
            <Th>Ações</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {campanhas.length === 0 ? (
            <LinhaTabela>
              <Td colSpan={6} className="text-muted-foreground">
                Nenhuma campanha.
              </Td>
            </LinhaTabela>
          ) : null}
          {campanhas.map((campanha) => {
            const regras = Array.isArray(campanha.regras_meta) ? (campanha.regras_meta as Registro[]) : [];
            const resumo = [...regras].sort((a, b) => numero(b.meta) - numero(a.meta));
            return (
              <LinhaTabela key={String(campanha.id)}>
                <Td className="font-medium">{texto(campanha.nome)}</Td>
                <Td>
                  {texto(campanha.data_inicio)}
                  <br />
                  {texto(campanha.data_fim)}
                </Td>
                <Td>
                  {resumo.length
                    ? resumo.map((regra) => (
                        <div key={String(regra.id ?? regra.meta)} className="text-xs">
                          Meta {texto(regra.meta)}: {moeda(regra.valor_premio)}
                        </div>
                      ))
                    : (
                      <div className="text-xs">
                        Meta {texto(campanha.meta_vendas)}: {moeda(campanha.valor_premio)}
                      </div>
                    )}
                </Td>
                <Td>Canal: {texto(campanha.canal_alvo) || "TODOS"}</Td>
                <Td>{campanha.ativo === false ? "Encerrada" : "Ativa"}</Td>
                <Td>
                  <div className="flex gap-2">
                    <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => onEditar(campanha)}>
                      Editar
                    </Button>
                    <BotaoExcluir slug={slug} id={String(campanha.id)} action={acaoExc} pendente={pendExc} />
                  </div>
                </Td>
              </LinhaTabela>
            );
          })}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
    </div>
  );
}

function rotuloTipo(tipo: string) {
  if (tipo === "DESCONTO") return "Desconto";
  if (tipo === "BONUS_PREMIACAO") return "Bônus/Premiação";
  if (tipo === "ADIANTAMENTO_CNPJ") return "Adiant. CNPJ";
  if (tipo === "ADIANTAMENTO_COMISSAO") return "Adiant. Comissão";
  return tipo;
}

function AbaBonusDescontos({ slug, lancamentos, usuarios }: Props) {
  const [mes, setMes] = useState(() => mesIsoAtualSP());
  const [bonus, acaoBonus, pendBonus] = useActionState(salvarLancamentoFinanceiro, INICIAL);
  const [desconto, acaoDesconto, pendDesconto] = useActionState(salvarLancamentoFinanceiro, INICIAL);
  const [dataEst, acaoData, pendData] = useActionState(editarDataLancamentoFinanceiro, INICIAL);
  const [excEst, acaoExc, pendExc] = useActionState(excluirLancamentoFinanceiro, INICIAL);
  const [editando, setEditando] = useState<string | null>(null);
  const pessoas = usuarios.filter((usuario) => usuario.is_active !== false);
  const doMes = lancamentos.filter((item) => texto(item.data).slice(0, 7) === mes);

  return (
    <div className="grid gap-3 xl:grid-cols-[16rem_16rem_minmax(0,1fr)]">
      <form action={acaoBonus} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
        <h3 className="text-sm font-semibold">Novo bônus/premiação</h3>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="tipo" value="BONUS_PREMIACAO" />
        <label className="flex flex-col gap-1 text-sm">
          Colaborador
          <select name="usuario" required className={CLASSE_SELECT} defaultValue="">
            <option value="">Selecione...</option>
            {pessoas.map((usuario) => (
              <option key={String(usuario.id)} value={String(usuario.id)}>
                {nomePessoa(usuario)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Tipo
          <Input value="Bônus/Premiação" readOnly />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Data (mês da folha)
          <Input name="data" type="date" required />
          <span className="text-[11px] text-muted-foreground">Define o mês em que o bônus entra na folha.</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Valor (R$)
          <Input name="valor" type="number" step="0.01" min="0.01" required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Observação
          <Input name="descricao" placeholder="Ex.: Meta batida, campanha avulsa" />
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pendBonus}>
          {pendBonus ? "Registrando…" : "Registrar"}
        </Button>
        <MensagemEstado {...bonus} />
        <p className="text-xs text-muted-foreground">
          Adiantamento CNPJ e de comissão são feitos pela esteira, nas vendas instaladas.
        </p>
      </form>

      <form action={acaoDesconto} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
        <h3 className="text-sm font-semibold">Novo desconto</h3>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="tipo" value="DESCONTO" />
        <label className="flex flex-col gap-1 text-sm">
          Colaborador
          <select name="usuario" required className={CLASSE_SELECT} defaultValue="">
            <option value="">Selecione...</option>
            {pessoas.map((usuario) => (
              <option key={String(usuario.id)} value={String(usuario.id)}>
                {nomePessoa(usuario)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Motivo
          <Input name="descricao" required placeholder="Ex: Equipamento perdido" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Data (mês da folha)
          <Input name="data" type="date" required />
          <span className="text-[11px] text-muted-foreground">Define o mês em que o desconto entra na folha.</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Valor (R$)
          <Input name="valor" type="number" step="0.01" required />
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pendDesconto}>
          {pendDesconto ? "Registrando…" : "Registrar"}
        </Button>
        <MensagemEstado {...desconto} />
      </form>

      <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Histórico de lançamentos</h3>
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="w-44" />
        </div>
        <MensagemEstado {...dataEst} />
        <BannerFeedbackAcao estado={excEst} mensagemSucessoPadrao="Lançamento excluído." />
        <AreaTabela className="max-h-[60vh]">
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Data</Th>
                <Th>Colaborador</Th>
                <Th>Tipo / descrição</Th>
                <Th className="text-right">Valor</Th>
                <Th>Ações</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {doMes.length === 0 ? (
                <LinhaTabela>
                  <Td colSpan={5} className="text-muted-foreground">
                    Nenhum lançamento neste mês.
                  </Td>
                </LinhaTabela>
              ) : null}
              {doMes.map((item) => {
                const id = String(item.id);
                const data = texto(item.data).slice(0, 10);
                return (
                  <LinhaTabela key={id}>
                    <Td>
                      {editando === id ? (
                        <form action={acaoData} className="flex items-center gap-1">
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="id" value={id} />
                          <Input name="data" type="date" defaultValue={data} required className="w-36" />
                          <Button type="submit" tamanho="pequeno" disabled={pendData}>
                            Salvar
                          </Button>
                        </form>
                      ) : data ? (
                        new Date(`${data}T12:00:00`).toLocaleDateString("pt-BR")
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>{texto(item.usuario_nome) || "—"}</Td>
                    <Td>
                      {rotuloTipo(texto(item.tipo))}
                      {item.descricao ? ` — ${texto(item.descricao)}` : ""}
                    </Td>
                    <Td className="text-right font-medium">{moeda(item.valor)}</Td>
                    <Td>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          tamanho="pequeno"
                          variante="contorno"
                          onClick={() => setEditando(editando === id ? null : id)}
                        >
                          Editar data
                        </Button>
                        <BotaoExcluir slug={slug} id={id} action={acaoExc} pendente={pendExc} />
                      </div>
                    </Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      </div>
    </div>
  );
}
