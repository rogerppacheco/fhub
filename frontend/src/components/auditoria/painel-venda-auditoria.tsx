"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Headphones,
  Landmark,
  LifeBuoy,
  LoaderCircle,
  MessageCircle,
  Mic,
  PhoneCall,
  Receipt,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { ModalLigar } from "@/components/auditoria/modal-ligar";
import { ModalPedidoAjudaGc } from "@/components/auditoria/modal-pedido-ajuda-gc";
import { ModalSemSlot } from "@/components/auditoria/modal-sem-slot";
import {
  BadgeStatus,
  CLASSE_SELECT_FORM,
} from "@/components/auditoria/tabela-operacional";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  alocarAuditoria,
  consultarBiometriaBrPronto,
  enviarResumoPlanoWhatsapp,
  enviarSemSlot,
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
  resolverUrlGravacaoAuditoria,
  saudacaoSaoPaulo,
  validarFormatoOs,
  type LigacaoHistorico,
  type VendaFilaAuditoria,
} from "@/lib/auditoria-modelos";
import type { FormaDePagamento, Plano, StatusDeVenda } from "@/lib/cadastros-modelos";
import { cn } from "@/lib/utils";
import {
  formatarMoedaBRL,
  nomeDaFormaDePagamento,
  nomeDoPlano,
  type VendaResumo,
} from "@/lib/vendas-modelos";

type Props = {
  slug: string;
  venda: VendaResumo & VendaFilaAuditoria;
  ligacoes: LigacaoHistorico[];
  auditorLogadoNome: string;
  auditorLogadoId: number;
  statusTratamento: StatusDeVenda[];
  planos: Plano[];
  formasPagamento: FormaDePagamento[];
  proximoVendaId: number | null;
};

type PassoId = "identidade" | "contato" | "endereco" | "oferta" | "finalizacao" | "retorno";

const PASSOS: { id: PassoId; numero: number; rotulo: string }[] = [
  { id: "identidade", numero: 1, rotulo: "Identificação" },
  { id: "contato", numero: 2, rotulo: "Contato" },
  { id: "endereco", numero: 3, rotulo: "Endereço" },
  { id: "oferta", numero: 4, rotulo: "Oferta & Pagto" },
  { id: "finalizacao", numero: 5, rotulo: "Agendamento" },
  { id: "retorno", numero: 6, rotulo: "Retorno" },
];

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const VALOR_FIXO_MENSAL = 30;

function digitos(v: string) {
  return v.replace(/\D/g, "");
}

function mascaraCpf(v: string) {
  const d = digitos(v).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function mascaraCpfCnpj(v: string) {
  const d = digitos(v).slice(0, 14);
  if (d.length <= 11) return mascaraCpf(d);
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function mascaraCelular(v: string) {
  const d = digitos(v).slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function mascaraFixo(v: string) {
  const d = digitos(v).slice(0, 10);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}

function mascaraCep(v: string) {
  const d = digitos(v).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function calcularIdade(dataNasc: string): string {
  if (!dataNasc || dataNasc.length < 10) return "—";
  const [ano, mes, dia] = dataNasc.slice(0, 10).split("-").map(Number);
  if (!ano || !mes || !dia) return "—";
  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  const m = hoje.getMonth() + 1 - mes;
  if (m < 0 || (m === 0 && hoje.getDate() < dia)) idade -= 1;
  return idade >= 0 && idade <= 130 ? `${idade} anos` : "—";
}

function tipoPagamento(nome: string): "CARTAO" | "DACC" | "BOLETO" | "OUTRO" {
  const n = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (n.includes("CARTAO") || n.includes("CREDITO")) return "CARTAO";
  if (n.includes("DEBITO") || n.includes("DACC")) return "DACC";
  if (n.includes("BOLETO")) return "BOLETO";
  return "OUTRO";
}

function CardFala({
  titulo,
  destaque = "padrao",
  children,
}: {
  titulo?: string;
  destaque?: "padrao" | "marca" | "alerta" | "perigo" | "sucesso";
  children: React.ReactNode;
}) {
  const estilos = {
    padrao: "border-border bg-muted/45 text-foreground",
    marca: "border-primary/30 bg-accent/60 text-foreground",
    alerta: "border-warning/40 bg-warning/10 text-foreground",
    perigo:
      "border-destructive/40 bg-destructive/10 text-destructive dark:border-red-500/40 dark:bg-red-500/12 dark:text-red-200",
    sucesso: "border-success/35 bg-success/10 text-foreground",
  }[destaque];

  return (
    <div className={cn("flex gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed", estilos)}>
      <Mic
        className={cn(
          "mt-0.5 size-4 shrink-0",
          destaque === "perigo"
            ? "text-destructive"
            : destaque === "alerta"
              ? "text-warning"
              : destaque === "sucesso"
                ? "text-success"
                : "text-primary",
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        {titulo ? (
          <p className="mb-0.5 text-[11px] font-semibold tracking-wide uppercase opacity-80">
            {titulo}
          </p>
        ) : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

function BotaoCopiarInline({ valor, rotulo }: { valor: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (!valor) return;
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      toast.success(`${rotulo} copiado.`);
      window.setTimeout(() => setCopiado(false), 1500);
    } catch {
      toast.error(`Não foi possível copiar ${rotulo.toLowerCase()}.`);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copiar()}
      title={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
      aria-label={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        copiado && "border-success/40 text-success",
      )}
    >
      {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export function PainelVendaAuditoria({
  slug,
  venda,
  ligacoes,
  auditorLogadoNome,
  auditorLogadoId,
  statusTratamento,
  planos,
  formasPagamento,
  proximoVendaId,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Navegação e conferência dos 6 passos
  const [passo, setPasso] = useState<PassoId>("identidade");
  const [conferidos, setConferidos] = useState<Record<PassoId, boolean>>({
    identidade: false,
    contato: false,
    endereco: false,
    oferta: false,
    finalizacao: false,
    retorno: false,
  });

  // Estado controlado unificado (nunca perde dados ao trocar de passo!)
  const [clienteNome, setClienteNome] = useState(venda.cliente_nome_razao_social ?? "");
  const [clienteCpf, setClienteCpf] = useState(mascaraCpfCnpj(venda.cliente_cpf_cnpj ?? ""));
  const [nomeMae, setNomeMae] = useState(venda.nome_mae ?? "");
  const [dataNascimento, setDataNascimento] = useState(venda.data_nascimento ?? "");
  const [mesNascPap, setMesNascPap] = useState(
    venda.mes_nascimento_pap != null ? String(venda.mes_nascimento_pap) : "",
  );
  const [cpfRep, setCpfRep] = useState(mascaraCpf(venda.cpf_representante_legal ?? ""));
  const [nomeRep, setNomeRep] = useState(venda.nome_representante_legal ?? "");
  const [checkBiometria, setCheckBiometria] = useState(venda.biometria_aprovada === true);

  const [telefone1, setTelefone1] = useState(mascaraCelular(venda.telefone1 ?? ""));
  const [telefone2, setTelefone2] = useState(mascaraCelular(venda.telefone2 ?? ""));
  const [clienteEmail, setClienteEmail] = useState(venda.cliente_email ?? "");

  const [checkFibra, setCheckFibra] = useState(false);
  const [checkViabilidade, setCheckViabilidade] = useState(false);
  const [cep, setCep] = useState(mascaraCep(venda.cep ?? ""));
  const [logradouro, setLogradouro] = useState(venda.logradouro ?? "");
  const [numeroResidencia, setNumeroResidencia] = useState(venda.numero_residencia ?? "");
  const [complemento, setComplemento] = useState(venda.complemento ?? "");
  const [bairro, setBairro] = useState(venda.bairro ?? "");
  const [cidade, setCidade] = useState(venda.cidade ?? "");
  const [estadoUf, setEstadoUf] = useState((venda.estado ?? "").toUpperCase());
  const [pontoReferencia, setPontoReferencia] = useState(venda.ponto_referencia ?? "");
  const [enderecoCopiado, setEnderecoCopiado] = useState(false);

  // Oferta, Fixo/Portabilidade e DACC
  const [planoId, setPlanoId] = useState(
    venda.plano?.id ? String(venda.plano.id) : "",
  );
  const [formaPagamentoId, setFormaPagamentoId] = useState(
    venda.forma_pagamento?.id ? String(venda.forma_pagamento.id) : "",
  );
  const [temFixo, setTemFixo] = useState(Boolean(venda.tem_fixo));
  const [temPortabilidade, setTemPortabilidade] = useState(
    Boolean(venda.tem_fixo && venda.tem_portabilidade_fixo),
  );
  const [numeroFixoPortabilidade, setNumeroFixoPortabilidade] = useState(
    mascaraFixo(venda.numero_fixo_portabilidade ?? ""),
  );
  const [bancoDacc, setBancoDacc] = useState(venda.banco_dacc ?? "");
  const [agenciaDacc, setAgenciaDacc] = useState(venda.agencia_dacc ?? "");
  const [contaDacc, setContaDacc] = useState(venda.conta_dacc ?? "");
  const [digitoDacc, setDigitoDacc] = useState(venda.digito_dacc ?? "");

  // Agendamento & Observações
  const [checkMaioridade, setCheckMaioridade] = useState(false);
  const [dataAg, setDataAg] = useState(venda.data_agendamento ?? "");
  const [periodoAg, setPeriodoAg] = useState(venda.periodo_agendamento ?? "");
  const [os, setOs] = useState(venda.ordem_servico ?? "");
  const [obs, setObs] = useState(venda.observacoes ?? "");

  // ViaCEP via BFF com AbortController
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  const cepAbortRef = useRef<AbortController | null>(null);

  // Cronômetro ao vivo e saudação (no cliente, evitando hydration mismatch)
  const [segundosAberto, setSegundosAberto] = useState(0);
  const [saudacao, setSaudacao] = useState<"Bom dia" | "Boa tarde" | "Boa noite">("Bom dia");

  useEffect(() => {
    const t0 = window.setTimeout(() => setSaudacao(saudacaoSaoPaulo()), 0);
    const id = window.setInterval(() => setSegundosAberto((s) => s + 1), 1000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(id);
      cepAbortRef.current?.abort();
    };
  }, []);

  // Modais auxiliares existentes
  const [modalLigar, setModalLigar] = useState(false);
  const [modalSemSlot, setModalSemSlot] = useState(false);
  const [modalAjuda, setModalAjuda] = useState(() => searchParams.get("ajuda") === "1");

  // Modais de Finalização (Reprovar/Pendenciar, Aprovar e Cadastrar, Só Auditar, Venda Aprovada!)
  const [modalReprovar, setModalReprovar] = useState(false);
  const [reproStatusId, setReproStatusId] = useState("");
  const [reproErro, setReproErro] = useState("");
  const [reproConcluido, setReproConcluido] = useState<string | null>(null);

  const [modalAgendamento, setModalAgendamento] = useState(false);
  const [agErro, setAgErro] = useState("");
  const [incluirSemSlot, setIncluirSemSlot] = useState(false);
  const [semSlotData, setSemSlotData] = useState("");
  const [semSlotTurno, setSemSlotTurno] = useState("MANHA");
  const [semSlotErro, setSemSlotErro] = useState("");
  const [semSlotOk, setSemSlotOk] = useState("");
  const semSlotArquivoRef = useRef<HTMLInputElement>(null);

  const [modalSoAuditar, setModalSoAuditar] = useState(false);
  const [auditadaErro, setAuditadaErro] = useState("");
  const [auditadaConcluida, setAuditadaConcluida] = useState(false);

  // Modal pós-aprovação preservado após refresh()!
  const [modalAprovada, setModalAprovada] = useState(false);
  const [mensagemAprovada, setMensagemAprovada] = useState("");
  const [msgCopiada, setMsgCopiada] = useState(false);
  const [avisoSemSlotPosAprovacao, setAvisoSemSlotPosAprovacao] = useState<string | null>(null);

  const [pendFinalizar, startFinalizar] = useTransition();

  // Server actions rápidas
  const [estadoAlocar, acaoAlocar, pendAlocar] = useActionState(alocarAuditoria, ACAO_INICIAL);
  const [estadoLiberar, acaoLiberar, pendLiberar] = useActionState(liberarAuditoria, ACAO_INICIAL);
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

  // Derivados
  const ehCnpj = digitos(clienteCpf).length === 14;
  const statusNome = (nomeStatusTratamento(venda) || "").toUpperCase();
  const cadastrada = statusNome.includes("CADASTRADA");
  const outroAuditorAlocado =
    Boolean(venda.auditor_atual_id) && venda.auditor_atual_id !== auditorLogadoId;

  const planoAtual = planos.find((p) => String(p.id) === planoId) ?? null;
  const planoNomeTexto = planoAtual?.nome || nomeDoPlano(venda);
  const formaAtual = formasPagamento.find((f) => String(f.id) === formaPagamentoId) ?? null;
  const formaNomeTexto = formaAtual?.nome || nomeDaFormaDePagamento(venda);
  const tipoPagto = tipoPagamento(formaNomeTexto);

  const valorPlanoNum = planoAtual
    ? Number(
        tipoPagto === "CARTAO" && planoAtual.valor_cartao
          ? planoAtual.valor_cartao
          : planoAtual.valor,
      )
    : Number.NaN;
  const valorTotalNum = Number.isFinite(valorPlanoNum)
    ? valorPlanoNum + (temFixo ? VALOR_FIXO_MENSAL : 0)
    : Number.NaN;

  const totalConferidos = PASSOS.filter((p) => conferidos[p.id]).length;
  const idxPassoAtual = PASSOS.findIndex((p) => p.id === passo);

  // Status disponíveis para Reprovar/Pendenciar (exclui CADASTRADA e AUDITADA)
  const statusReprovacao = statusTratamento.filter((s) => {
    const n = (s.nome || "").toUpperCase();
    return n !== "CADASTRADA" && n !== "AUDITADA";
  });
  const statusReproSelecionado = statusReprovacao.find((s) => String(s.id) === reproStatusId);
  const exigeAguardandoPagamento = Boolean(
    statusReproSelecionado?.nome.toUpperCase().includes("AGUARDANDO PAGAMENTO"),
  );

  function montarDadosAtualizados(): Record<string, unknown> {
    const dados: Record<string, unknown> = {
      cliente_nome: clienteNome,
      cliente_cpf: clienteCpf,
      cliente_email: clienteEmail,
      nome_mae: nomeMae,
      data_nascimento: dataNascimento,
      mes_nascimento_pap: mesNascPap,
      cpf_representante_legal: cpfRep,
      nome_representante_legal: nomeRep,
      telefone1,
      telefone2,
      cep,
      logradouro,
      numero: numeroResidencia,
      complemento,
      bairro,
      cidade,
      estado: estadoUf,
      referencia: pontoReferencia,
      tem_fixo: temFixo,
      tem_portabilidade_fixo: temFixo && temPortabilidade,
      numero_fixo_portabilidade: temFixo && temPortabilidade ? numeroFixoPortabilidade : "",
      banco_dacc: bancoDacc,
      agencia_dacc: agenciaDacc,
      conta_dacc: contaDacc,
      digito_dacc: digitoDacc,
      ordem_servico: os.trim(),
      data_agendamento: dataAg,
      periodo_agendamento: periodoAg,
    };
    if (planoId) dados.plano = Number(planoId);
    if (formaPagamentoId) dados.forma_pagamento = Number(formaPagamentoId);
    return dados;
  }

  function montarMensagemAprovacao(osFinal: string, dataFinal: string, turnoFinal: string) {
    const planoUpper = (planoNomeTexto || "—").toUpperCase();
    const nomeUpper = (clienteNome || "—").toUpperCase();
    const vendedorUpper = (venda.vendedor_nome || "—").toUpperCase();
    const isDacc = tipoPagto === "DACC" ? "SIM" : "NÃO";
    const dataFmt = dataFinal ? dataFinal.split("-").reverse().join("/") : "";

    const linhas = [
      "APROVADO!✅✅",
      `PLANO ADQUIRIDO: ${planoUpper}${temFixo ? (temPortabilidade && numeroFixoPortabilidade ? ` + FIXO (PORTAB. ${numeroFixoPortabilidade})` : " + FIXO") : ""}`,
      `NOME DO CLIENTE: ${nomeUpper}`,
      `CPF/CNPJ: ${clienteCpf || "—"}`,
    ];
    if (osFinal) linhas.push(`OS: ${osFinal}`);
    linhas.push(`DACC: ${isDacc}`);
    if (dataFmt) {
      const horario =
        turnoFinal === "MANHA"
          ? "08:00 às 12:00"
          : turnoFinal === "TARDE"
            ? "13:00 às 18:00"
            : turnoFinal;
      linhas.push(`AGENDAMENTO: Agendamento confirmado para o dia ${dataFmt} ${horario}`.trim());
    }
    linhas.push(`VENDEDOR: ${vendedorUpper}`);
    linhas.push("⚠FATURA, SEGUNDA VIA OU DÚVIDAS");
    return linhas.join("\n");
  }

  async function buscarCepViaBff(cepAlvo: string) {
    const digits = digitos(cepAlvo);
    if (digits.length !== 8) return;
    cepAbortRef.current?.abort();
    const ctrl = new AbortController();
    cepAbortRef.current = ctrl;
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
            "CEP não encontrado. Preencha manualmente.",
        );
        return;
      }
      if (dados.logradouro) setLogradouro(dados.logradouro.toUpperCase());
      if (dados.bairro) setBairro(dados.bairro.toUpperCase());
      if (dados.localidade) setCidade(dados.localidade.toUpperCase());
      if (dados.uf) setEstadoUf(dados.uf.toUpperCase());
    } catch {
      if (!ctrl.signal.aborted) setAvisoCep("Consulta de CEP indisponível agora.");
    } finally {
      if (!ctrl.signal.aborted) setBuscandoCep(false);
    }
  }

  async function copiarEnderecoCompleto() {
    const texto = [
      logradouro,
      numeroResidencia ? `Nº ${numeroResidencia}` : "",
      complemento,
      bairro,
      cidade && estadoUf ? `${cidade}/${estadoUf}` : cidade || estadoUf,
      cep ? `CEP ${cep}` : "",
      pontoReferencia ? `Ref: ${pontoReferencia}` : "",
    ]
      .filter(Boolean)
      .join(", ");
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setEnderecoCopiado(true);
      toast.success("Endereço completo copiado.");
      window.setTimeout(() => setEnderecoCopiado(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o endereço.");
    }
  }

  function confirmarReprovacao() {
    setReproErro("");
    if (!reproStatusId) {
      setReproErro("Selecione o motivo / novo status.");
      return;
    }
    if (exigeAguardandoPagamento) {
      if (!validarFormatoOs(os)) {
        setReproErro(
          "Para AGUARDANDO PAGAMENTO informe O.S. válida (8 dígitos ou X-12 dígitos).",
        );
        return;
      }
      if (!dataAg || !periodoAg) {
        setReproErro("Para AGUARDANDO PAGAMENTO informe Data e Turno do agendamento.");
        return;
      }
    }

    startFinalizar(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("venda_id", String(venda.id));
      fd.set("status", reproStatusId);
      fd.set("observacoes", obs);
      fd.set("ordem_servico", os.trim());
      fd.set("data_agendamento", dataAg);
      fd.set("periodo_agendamento", periodoAg);
      fd.set("dados_atualizados_json", JSON.stringify(montarDadosAtualizados()));

      const res = await finalizarAuditoria(ACAO_INICIAL, fd);
      if (!res.ok) {
        setReproErro(res.erro || "Falha ao atualizar status.");
        return;
      }
      setReproConcluido(statusReproSelecionado?.nome || "Status atualizado");
    });
  }

  function confirmarAprovarCadastrar() {
    setAgErro("");
    setSemSlotErro("");
    setSemSlotOk("");

    if (!validarFormatoOs(os)) {
      setAgErro("O.S. obrigatória e válida: 8 dígitos (08907507) ou X-12 dígitos (4-212051254235).");
      return;
    }
    if (!dataAg || !periodoAg) {
      setAgErro("Informe a Data e o Turno do agendamento.");
      return;
    }
    if (temFixo && temPortabilidade && digitos(numeroFixoPortabilidade).length !== 10) {
      setAgErro("Número fixo de portabilidade inválido (informe DDD + 8 dígitos no Passo 4).");
      return;
    }
    if (incluirSemSlot) {
      const arquivo = semSlotArquivoRef.current?.files?.[0];
      if (!semSlotData || !semSlotTurno || !arquivo) {
        setSemSlotErro("Para enviar Sem SLOT, informe Data desejada, Turno e o Print do PAP.");
        return;
      }
    }

    startFinalizar(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("venda_id", String(venda.id));
      fd.set("status", "CADASTRADA");
      fd.set("observacoes", obs);
      fd.set("ordem_servico", os.trim());
      fd.set("data_agendamento", dataAg);
      fd.set("periodo_agendamento", periodoAg);
      fd.set("dados_atualizados_json", JSON.stringify(montarDadosAtualizados()));

      const res = await finalizarAuditoria(ACAO_INICIAL, fd);
      if (!res.ok) {
        setAgErro(res.erro || "Falha ao aprovar e cadastrar venda.");
        return;
      }

      let avisoPos: string | null = null;
      if (incluirSemSlot) {
        const arquivo = semSlotArquivoRef.current?.files?.[0];
        if (arquivo) {
          const fdSlot = new FormData();
          fdSlot.set("slug", slug);
          fdSlot.set("venda_id", String(venda.id));
          fdSlot.set("uf", estadoUf.toUpperCase());
          fdSlot.set("telefone_contato", telefone1 || telefone2);
          fdSlot.set("data_desejada_cliente", semSlotData);
          fdSlot.set("turno_desejado_cliente", semSlotTurno);
          fdSlot.set("imagem", arquivo);
          const resSlot = await enviarSemSlot(ACAO_INICIAL, fdSlot);
          if (resSlot.ok) {
            avisoPos = resSlot.detalhe || "Sem SLOT enviado com sucesso.";
            setSemSlotOk(avisoPos);
          } else {
            avisoPos = `Venda CADASTRADA, mas o envio de Sem SLOT falhou: ${resSlot.erro || "tente pelo botão Sem SLOT."}`;
          }
        }
      }

      const textoWpp = montarMensagemAprovacao(os.trim(), dataAg, periodoAg);
      setMensagemAprovada(textoWpp);
      setAvisoSemSlotPosAprovacao(avisoPos);
      setMsgCopiada(false);
      setModalAgendamento(false);
      setModalAprovada(true);
    });
  }

  function confirmarSoAuditar() {
    setAuditadaErro("");
    if (temFixo && temPortabilidade && digitos(numeroFixoPortabilidade).length !== 10) {
      setAuditadaErro("Número fixo de portabilidade inválido (informe DDD + 8 dígitos no Passo 4).");
      return;
    }
    startFinalizar(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("venda_id", String(venda.id));
      fd.set("status", "AUDITADA");
      fd.set("observacoes", obs);
      fd.set("ordem_servico", os.trim());
      fd.set("data_agendamento", dataAg);
      fd.set("periodo_agendamento", periodoAg);
      fd.set("dados_atualizados_json", JSON.stringify(montarDadosAtualizados()));

      const res = await finalizarAuditoria(ACAO_INICIAL, fd);
      if (!res.ok) {
        setAuditadaErro(res.erro || "Falha ao marcar como auditada.");
        return;
      }
      setAuditadaConcluida(true);
    });
  }

  const erroRapido =
    estadoAlocar.erro ||
    estadoLiberar.erro ||
    estadoScript.erro ||
    estadoResumo.erro ||
    estadoBio.erro ||
    estadoSyncLig.erro;

  const okRapido =
    estadoScript.ok
      ? estadoScript.detalhe || "Alterações salvas."
      : estadoResumo.ok
        ? estadoResumo.detalhe || "Resumo enviado ao WhatsApp do cliente."
        : estadoBio.ok
          ? estadoBio.detalhe || "Biometria consultada."
          : estadoAlocar.ok
            ? "Venda alocada para você."
            : estadoLiberar.ok
              ? "Venda liberada na fila."
              : estadoSyncLig.ok
                ? estadoSyncLig.detalhe || "Gravação sincronizada."
                : "";

  const [bannerDispensadoRef, setBannerDispensadoRef] = useState<{
    alocar: typeof estadoAlocar;
    liberar: typeof estadoLiberar;
    script: typeof estadoScript;
    resumo: typeof estadoResumo;
    bio: typeof estadoBio;
    sync: typeof estadoSyncLig;
  } | null>(null);

  const bannerOculto =
    bannerDispensadoRef !== null &&
    bannerDispensadoRef.alocar === estadoAlocar &&
    bannerDispensadoRef.liberar === estadoLiberar &&
    bannerDispensadoRef.script === estadoScript &&
    bannerDispensadoRef.resumo === estadoResumo &&
    bannerDispensadoRef.bio === estadoBio &&
    bannerDispensadoRef.sync === estadoSyncLig;

  const bioAprovada = estadoBio.ok
    ? estadoBio.detalhe?.includes("APROVADA")
    : venda.biometria_aprovada;

  return (
    <div className="flex w-full flex-col gap-3 pb-24 lg:pb-6">
      {/* Topo compacto */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/t/${slug}/auditoria`}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Fila
          </Link>
          <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            Auditoria #{venda.id}
          </h1>
          <BadgeStatus>{nomeStatusTratamento(venda)}</BadgeStatus>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            · {clienteNome || "Cliente"}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium text-foreground tabular-nums">
            <Clock className="size-3 text-primary" aria-hidden="true" />
            {formatarDuracao(segundosAberto)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium text-foreground tabular-nums">
            {totalConferidos}/6 conferidas
          </span>
        </div>
      </header>

      {/* Alerta se outro auditor estiver alocado */}
      {outroAuditorAlocado ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2 text-xs font-medium text-warning"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Atenção: esta venda está atualmente alocada para{" "}
            <strong>{venda.auditor_atual_nome}</strong>.
          </span>
        </div>
      ) : null}

      {/* Feedback dispensável WCAG AA */}
      {!bannerOculto && (erroRapido || okRapido) ? (
        <div
          role={erroRapido ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium",
            erroRapido
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-success/30 bg-success/10 text-foreground",
          )}
        >
          <span>{erroRapido || okRapido}</span>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={() =>
              setBannerDispensadoRef({
                alocar: estadoAlocar,
                liberar: estadoLiberar,
                script: estadoScript,
                resumo: estadoResumo,
                bio: estadoBio,
                sync: estadoSyncLig,
              })
            }
            className="inline-flex size-5 items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Layout 2 colunas (Esquerda: Roteiro 1..6 | Direita: Resumo & Ações sticky) */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Coluna Esquerda: Stepper + Form unificado */}
        <div className="flex min-w-0 flex-col gap-3">
          {/* Stepper visual 1..6 + barra de progresso */}
          <div className="rounded-2xl border border-border bg-card p-3 shadow-xs">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Roteiro de Auditoria</span>
              <span className="font-semibold text-foreground tabular-nums">
                {totalConferidos} de 6 etapas conferidas
              </span>
            </div>
            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round((totalConferidos / PASSOS.length) * 100)}%` }}
              />
            </div>
            <nav
              aria-label="Etapas do roteiro de auditoria"
              className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-6"
            >
              {PASSOS.map((item) => {
                const ativo = item.id === passo;
                const ok = conferidos[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`auditoria-passo-${item.numero}`}
                    aria-label={`Etapa ${item.numero}: ${item.rotulo}`}
                    aria-current={ativo ? "step" : undefined}
                    onClick={() => setPasso(item.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                      ativo
                        ? "border-primary bg-nav-ativa text-primary"
                        : ok
                          ? "border-success/35 bg-success/8 text-foreground hover:bg-success/12"
                          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                        ok
                          ? "bg-success text-white dark:text-slate-950"
                          : ativo
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {ok ? <Check className="size-3" aria-hidden="true" /> : item.numero}
                    </span>
                    <span className="truncate">{item.rotulo}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Form principal com inputs hidden unificados para Salvar rascunho de TODAS as etapas */}
          <form
            action={acaoScript}
            className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5"
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <input type="hidden" name="cliente_nome_razao_social" value={clienteNome} />
            <input type="hidden" name="cliente_cpf_cnpj" value={clienteCpf} />
            <input type="hidden" name="nome_mae" value={nomeMae} />
            <input type="hidden" name="data_nascimento" value={dataNascimento} />
            <input type="hidden" name="mes_nascimento_pap" value={mesNascPap} />
            <input type="hidden" name="cpf_representante_legal" value={cpfRep} />
            <input type="hidden" name="nome_representante_legal" value={nomeRep} />
            <input type="hidden" name="telefone1" value={telefone1} />
            <input type="hidden" name="telefone2" value={telefone2} />
            <input type="hidden" name="cliente_email" value={clienteEmail} />
            <input type="hidden" name="cep" value={cep} />
            <input type="hidden" name="logradouro" value={logradouro} />
            <input type="hidden" name="numero_residencia" value={numeroResidencia} />
            <input type="hidden" name="complemento" value={complemento} />
            <input type="hidden" name="bairro" value={bairro} />
            <input type="hidden" name="cidade" value={cidade} />
            <input type="hidden" name="estado" value={estadoUf} />
            <input type="hidden" name="ponto_referencia" value={pontoReferencia} />
            <input type="hidden" name="plano" value={planoId} />
            <input type="hidden" name="forma_pagamento" value={formaPagamentoId} />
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
            <input type="hidden" name="banco_dacc" value={bancoDacc} />
            <input type="hidden" name="agencia_dacc" value={agenciaDacc} />
            <input type="hidden" name="conta_dacc" value={contaDacc} />
            <input type="hidden" name="digito_dacc" value={digitoDacc} />
            <input type="hidden" name="ordem_servico" value={os} />
            <input type="hidden" name="data_agendamento" value={dataAg} />
            <input type="hidden" name="periodo_agendamento" value={periodoAg} />
            <input type="hidden" name="observacoes" value={obs} />

            {/* PASSO 1 — INTRODUÇÃO E IDENTIFICAÇÃO */}
            {passo === "identidade" ? (
              <div className="flex flex-col gap-4">
                <CardFala titulo="Fala de abertura" destaque="marca">
                  <p>
                    &ldquo;{saudacao}, tudo bem? Aqui é a(o){" "}
                    <strong>{auditorLogadoNome}</strong> da Nio Fibra. Estou ligando para confirmar
                    os dados do seu pedido e passar algumas informações importantes. Posso prosseguir
                    com a auditoria?&rdquo;
                  </p>
                </CardFala>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <p className="mb-1 text-xs font-medium text-primary">
                      &ldquo;Poderia, por gentileza, confirmar seu nome completo?&rdquo;
                    </p>
                    <div className="flex gap-1.5">
                      <Input
                        value={clienteNome}
                        onChange={(e) => setClienteNome(e.target.value.toUpperCase())}
                        placeholder="Nome / Razão social"
                        className="uppercase"
                      />
                      <BotaoCopiarInline valor={clienteNome} rotulo="Nome" />
                    </div>
                  </div>
                  <div className="sm:col-span-5">
                    <p className="mb-1 text-xs font-medium text-primary">
                      &ldquo;Poderia me informar o seu CPF?&rdquo;
                    </p>
                    <div className="flex gap-1.5">
                      <Input
                        value={clienteCpf}
                        onChange={(e) => setClienteCpf(mascaraCpfCnpj(e.target.value))}
                        maxLength={18}
                        className="font-mono tabular-nums"
                      />
                      <BotaoCopiarInline valor={digitos(clienteCpf)} rotulo="CPF/CNPJ" />
                    </div>
                  </div>

                  <div className="sm:col-span-6">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Nome da mãe
                      <div className="flex gap-1.5">
                        <Input
                          value={nomeMae}
                          onChange={(e) => setNomeMae(e.target.value.toUpperCase())}
                          placeholder="Como no PAP (pode incluir *)"
                          className="uppercase"
                        />
                        <BotaoCopiarInline valor={nomeMae} rotulo="Nome da mãe" />
                      </div>
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Data de nascimento
                      <Input
                        type="date"
                        value={dataNascimento}
                        onChange={(e) => setDataNascimento(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-1">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Mês PAP
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={mesNascPap}
                        onChange={(e) => setMesNascPap(e.target.value)}
                        placeholder="1-12"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Idade
                      <Input value={calcularIdade(dataNascimento)} readOnly className="bg-muted/50" />
                    </label>
                  </div>
                </div>

                {ehCnpj ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-3">
                    <p className="text-xs font-semibold text-foreground">
                      Representante Legal (CNPJ) — &ldquo;Por favor, confirme os dados do
                      representante legal.&rdquo;
                    </p>
                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                          CPF representante
                          <Input
                            value={cpfRep}
                            onChange={(e) => setCpfRep(mascaraCpf(e.target.value))}
                            maxLength={14}
                            className="font-mono tabular-nums"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-7">
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                          Nome representante
                          <Input
                            value={nomeRep}
                            onChange={(e) => setNomeRep(e.target.value.toUpperCase())}
                            className="uppercase"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Bloco Biometria Br Pronto */}
                <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/35 p-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={checkBiometria}
                      onChange={(e) => setCheckBiometria(e.target.checked)}
                      className="size-4"
                    />
                    Verifiquei se a Biometria está APROVADA (Prazo link 48h)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tom={
                        bioAprovada === true
                          ? "positivo"
                          : bioAprovada === false
                            ? "negativo"
                            : "neutro"
                      }
                    >
                      {bioAprovada === true
                        ? "Biometria APROVADA"
                        : bioAprovada === false
                          ? "Biometria NÃO aprovada"
                          : "Biometria não consultada"}
                    </Badge>
                    {venda.biometria_data_apta ? (
                      <span className="text-xs text-muted-foreground">
                        Apta em {venda.biometria_data_apta}
                      </span>
                    ) : null}
                    <Button
                      type="submit"
                      formAction={acaoBio}
                      tamanho="pequeno"
                      variante="contorno"
                      disabled={pendBio}
                    >
                      {pendBio ? (
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="size-3.5" aria-hidden="true" />
                      )}
                      {pendBio ? "Consultando…" : "Checar biometria Br Pronto"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* PASSO 2 — CONFIRMAÇÃO DE CONTATO */}
            {passo === "contato" ? (
              <div className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs font-medium text-primary">
                      &ldquo;Qual é o seu número de telefone no WhatsApp?&rdquo;
                    </p>
                    <div className="flex gap-1.5">
                      <Input
                        value={telefone1}
                        onChange={(e) => setTelefone1(mascaraCelular(e.target.value))}
                        maxLength={15}
                        placeholder="(31) 99999-9999"
                        className="font-mono tabular-nums"
                      />
                      <BotaoCopiarInline valor={digitos(telefone1)} rotulo="WhatsApp" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <p className="text-xs font-medium text-primary">
                      &ldquo;Poderia me informar um segundo telefone de contato?&rdquo;
                    </p>
                    <div className="flex gap-1.5">
                      <Input
                        value={telefone2}
                        onChange={(e) => setTelefone2(mascaraCelular(e.target.value))}
                        maxLength={15}
                        placeholder="(31) 98888-8888"
                        className="font-mono tabular-nums"
                      />
                      <BotaoCopiarInline valor={digitos(telefone2)} rotulo="Telefone 2" />
                    </div>
                  </div>
                </div>

                <CardFala titulo="Aviso obrigatório de aceite no WhatsApp" destaque="marca">
                  <p>
                    &ldquo;Lembrando que é nesse número que você receberá a confirmação do pedido.
                    Para confirmar a instalação, preciso que após receber a mensagem da Nio no seu
                    WhatsApp você digite <strong>&apos;SIM&apos;</strong>. No WhatsApp da Nio, você
                    poderá acompanhar a instalação em tempo real e até mesmo reagendar.&rdquo;
                  </p>
                </CardFala>

                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-medium text-primary">
                    &ldquo;Qual é o seu endereço de e-mail?&rdquo;
                  </p>
                  <div className="flex gap-1.5">
                    <Input
                      type="email"
                      value={clienteEmail}
                      onChange={(e) => setClienteEmail(e.target.value)}
                      placeholder="cliente@email.com"
                    />
                    <BotaoCopiarInline valor={clienteEmail} rotulo="E-mail" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/35 p-3">
                  <span className="text-xs text-muted-foreground">
                    Disparar o resumo do plano e endereço para o WhatsApp 1 do cliente:
                  </span>
                  <Button
                    type="submit"
                    formAction={acaoResumo}
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendResumo}
                  >
                    <MessageCircle className="size-3.5 text-success" aria-hidden="true" />
                    {pendResumo ? "Enviando…" : "Enviar resumo WhatsApp"}
                  </Button>
                </div>
              </div>
            ) : null}

            {/* PASSO 3 — ENDEREÇO DE INSTALAÇÃO */}
            {passo === "endereco" ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-4 rounded-xl border border-border bg-muted/35 p-3 text-xs font-medium text-foreground">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checkFibra}
                      onChange={(e) => setCheckFibra(e.target.checked)}
                      className="size-4"
                    />
                    Questionei se o endereço já possui Fibra instalada?
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checkViabilidade}
                      onChange={(e) => setCheckViabilidade(e.target.checked)}
                      className="size-4"
                    />
                    Validei a viabilidade no sistema (DFV/Site/Portal)?
                  </label>
                </div>

                <CardFala titulo="Confirmação de endereço" destaque="marca">
                  <p>
                    &ldquo;Agora, vamos confirmar o seu endereço de instalação. Poderia confirmar:
                    Nome da Rua, Número e CEP?&rdquo;
                  </p>
                </CardFala>

                {avisoCep ? (
                  <p className="rounded-lg border border-warning/35 bg-warning/10 px-3 py-1.5 text-xs text-warning">
                    {avisoCep}
                  </p>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      CEP
                      <div className="flex gap-1.5">
                        <Input
                          value={cep}
                          onChange={(e) => {
                            const f = mascaraCep(e.target.value);
                            setCep(f);
                            if (digitos(f).length === 8) void buscarCepViaBff(f);
                          }}
                          onBlur={() => void buscarCepViaBff(cep)}
                          maxLength={9}
                          className="font-mono tabular-nums"
                        />
                        <Button
                          type="button"
                          tamanho="icone"
                          variante="contorno"
                          disabled={buscandoCep || digitos(cep).length !== 8}
                          title="Buscar CEP"
                          onClick={() => void buscarCepViaBff(cep)}
                        >
                          {buscandoCep ? (
                            <LoaderCircle className="size-3.5 animate-spin" />
                          ) : (
                            <Search className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </label>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Logradouro
                      <Input
                        value={logradouro}
                        onChange={(e) => setLogradouro(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Número
                      <Input
                        value={numeroResidencia}
                        onChange={(e) => setNumeroResidencia(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Complemento
                      <Input
                        value={complemento}
                        onChange={(e) => setComplemento(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Bairro
                      <Input
                        value={bairro}
                        onChange={(e) => setBairro(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Cidade
                      <Input
                        value={cidade}
                        onChange={(e) => setCidade(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      UF
                      <select
                        value={estadoUf}
                        onChange={(e) => setEstadoUf(e.target.value)}
                        className={CLASSE_SELECT_FORM}
                      >
                        <option value="">—</option>
                        {UFS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="sm:col-span-12">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      Ponto de referência
                      <Input
                        value={pontoReferencia}
                        onChange={(e) => setPontoReferencia(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardFala destaque="sucesso">
                    <span className="font-medium">&ldquo;Ok, endereço confirmado.&rdquo;</span>
                  </CardFala>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    onClick={() => void copiarEnderecoCompleto()}
                  >
                    {enderecoCopiado ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                    {enderecoCopiado ? "Endereço copiado" : "Copiar endereço completo"}
                  </Button>
                </div>
              </div>
            ) : null}

            {/* PASSO 4 — OFERTA, FIXO/PORTABILIDADE E PAGAMENTO */}
            {passo === "oferta" ? (
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 rounded-xl border border-border bg-muted/35 p-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Plano contratado
                      <select
                        value={planoId}
                        onChange={(e) => setPlanoId(e.target.value)}
                        className={CLASSE_SELECT_FORM}
                      >
                        <option value="">Selecione</option>
                        {planos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.operadora_nome ? `${p.operadora_nome} — ` : ""}
                            {p.nome} ({formatarMoedaBRL(p.valor)})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Forma de pagamento
                      <select
                        value={formaPagamentoId}
                        onChange={(e) => setFormaPagamentoId(e.target.value)}
                        className={CLASSE_SELECT_FORM}
                      >
                        <option value="">Selecione</option>
                        {formasPagamento.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                      Telefone fixo
                      <select
                        value={temFixo ? "true" : "false"}
                        onChange={(e) => {
                          const ativo = e.target.value === "true";
                          setTemFixo(ativo);
                          if (!ativo) {
                            setTemPortabilidade(false);
                            setNumeroFixoPortabilidade("");
                          }
                        }}
                        className={CLASSE_SELECT_FORM}
                      >
                        <option value="false">Sem fixo</option>
                        <option value="true">Com fixo (+ R$ 30,00)</option>
                      </select>
                    </label>
                  </div>

                  {temFixo ? (
                    <>
                      <div className="sm:col-span-5">
                        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                          Portabilidade de fixo?
                          <select
                            value={temPortabilidade ? "true" : "false"}
                            onChange={(e) => {
                              const ativo = e.target.value === "true";
                              setTemPortabilidade(ativo);
                              if (!ativo) setNumeroFixoPortabilidade("");
                            }}
                            className={CLASSE_SELECT_FORM}
                          >
                            <option value="false">Não (nova linha)</option>
                            <option value="true">Sim (portar número)</option>
                          </select>
                        </label>
                      </div>
                      {temPortabilidade ? (
                        <div className="sm:col-span-7">
                          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                            Número fixo a portar (10 dígitos)
                            <Input
                              value={numeroFixoPortabilidade}
                              onChange={(e) =>
                                setNumeroFixoPortabilidade(mascaraFixo(e.target.value))
                              }
                              placeholder="(31) 3333-4444"
                              maxLength={14}
                              className="font-mono tabular-nums"
                            />
                          </label>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>

                {/* Fala dinâmica interpolada em tempo real */}
                <CardFala titulo="Fala da oferta e valor" destaque="marca">
                  <p>
                    &ldquo;O plano que você contratou foi o{" "}
                    <strong className="uppercase text-primary">{planoNomeTexto}</strong> com o valor
                    de{" "}
                    <strong className="text-success">
                      {Number.isFinite(valorPlanoNum) ? formatarMoedaBRL(valorPlanoNum) : "—"}
                    </strong>
                    {temFixo ? (
                      <>
                        , mais o telefone fixo de{" "}
                        <strong className="text-success">
                          {formatarMoedaBRL(VALOR_FIXO_MENSAL)}
                        </strong>
                        {temPortabilidade && numeroFixoPortabilidade ? (
                          <>
                            {" "}
                            (com portabilidade do número{" "}
                            <strong className="font-mono">{numeroFixoPortabilidade}</strong>)
                          </>
                        ) : null}
                        , totalizando{" "}
                        <strong className="text-success">
                          {Number.isFinite(valorTotalNum) ? formatarMoedaBRL(valorTotalNum) : "—"}
                        </strong>
                      </>
                    ) : null}
                    , e a forma de pagamento foi{" "}
                    <strong className="uppercase">{formaNomeTexto}</strong>.&rdquo;
                  </p>
                </CardFala>

                <div className="grid gap-3 sm:grid-cols-2">
                  <CardFala titulo="Valor fixo">
                    &ldquo;O valor mensal será fixo até <strong>janeiro de 2028</strong>.&rdquo;
                  </CardFala>
                  <CardFala titulo="Fidelidade">
                    &ldquo;A fidelidade do plano é de 12 meses. Você está ciente do valor
                    contratado, do plano e da fidelidade mencionada?&rdquo;{" "}
                    <span className="text-xs text-muted-foreground">
                      (Informar taxa de habilitação proporcional em caso de cancelamento em 12 meses)
                    </span>
                  </CardFala>
                </div>

                {/* Script dinâmico por forma de pagamento */}
                {tipoPagto === "CARTAO" ? (
                  <div className="flex flex-col gap-2 rounded-xl border border-primary/25 bg-accent/35 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-primary uppercase">
                      <CreditCard className="size-3.5" aria-hidden="true" />
                      Script Cartão de Crédito
                    </p>
                    <ul className="grid gap-2 text-xs text-foreground sm:grid-cols-2">
                      <li className="rounded-lg border border-border bg-card p-2.5">
                        &ldquo;É importante verificar se você possui limite disponível.&rdquo;
                      </li>
                      <li className="rounded-lg border border-border bg-card p-2.5">
                        &ldquo;Você terá até 24h para preencher o link com os dados do cartão.&rdquo;
                      </li>
                      <li className="rounded-lg border border-border bg-card p-2.5">
                        &ldquo;Após o cadastro, é feita uma pré-reserva. No dia da instalação, essa
                        pré-reserva vira cobrança.&rdquo;
                      </li>
                      <li className="rounded-lg border border-border bg-card p-2.5">
                        &ldquo;A data de vencimento será a mesma da fatura do seu cartão.&rdquo;
                      </li>
                    </ul>
                  </div>
                ) : null}

                {tipoPagto === "DACC" ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-accent/35 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-primary uppercase">
                      <Landmark className="size-3.5" aria-hidden="true" />
                      Script Débito em Conta (DACC)
                    </p>
                    <CardFala>
                      &ldquo;Por favor, confirme: Banco, Agência e Conta.&rdquo;
                    </CardFala>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-5">
                        Banco
                        <Input
                          value={bancoDacc}
                          onChange={(e) => setBancoDacc(e.target.value.toUpperCase())}
                          placeholder="Ex.: ITAÚ, BB, CAIXA"
                          className="uppercase"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-3">
                        Agência
                        <Input
                          value={agenciaDacc}
                          onChange={(e) => setAgenciaDacc(e.target.value)}
                          className="font-mono tabular-nums"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-3">
                        Conta
                        <Input
                          value={contaDacc}
                          onChange={(e) => setContaDacc(e.target.value)}
                          className="font-mono tabular-nums"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-1">
                        Díg.
                        <Input
                          value={digitoDacc}
                          onChange={(e) => setDigitoDacc(e.target.value)}
                          maxLength={5}
                          className="font-mono tabular-nums"
                        />
                      </label>
                    </div>
                    <CardFala titulo="Alerta obrigatório de autorização no app" destaque="perigo">
                      <strong>
                        &ldquo;Se for Banco do Brasil, Santander ou Nubank, você precisa entrar no
                        app do banco e autorizar o débito.&rdquo;
                      </strong>
                    </CardFala>
                    <CardFala>
                      &ldquo;O primeiro pagamento será por <strong>BOLETO</strong> (vencimento para
                      25 dias após instalação). O débito automático inicia no 2º mês.&rdquo;
                    </CardFala>
                  </div>
                ) : null}

                {tipoPagto === "BOLETO" ? (
                  <div className="flex flex-col gap-2 rounded-xl border border-primary/25 bg-accent/35 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-primary uppercase">
                      <Receipt className="size-3.5" aria-hidden="true" />
                      Script Boleto
                    </p>
                    <CardFala>
                      &ldquo;No dia da instalação, você receberá o boleto por WhatsApp, com
                      vencimento para 25 dias após a instalação.&rdquo;
                    </CardFala>
                  </div>
                ) : null}

                <CardFala titulo="Regra de vencimento" destaque="alerta">
                  <strong>
                    &ldquo;Importante: Não há como escolher ou mudar a data de vencimento; ela é
                    definida pela data da instalação.&rdquo;
                  </strong>
                </CardFala>
              </div>
            ) : null}

            {/* PASSO 5 — AGENDAMENTO E ENCERRAMENTO */}
            {passo === "finalizacao" ? (
              <div className="flex flex-col gap-4">
                <CardFala titulo="1. Agendamento" destaque="marca">
                  &ldquo;Poderia me informar qual o melhor dia da semana e horário (manhã ou tarde)
                  para agendarmos a instalação?&rdquo;
                </CardFala>

                <div className="grid gap-3 rounded-xl border border-border bg-muted/35 p-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Data preferencial de agendamento
                    <Input
                      type="date"
                      value={dataAg}
                      onChange={(e) => setDataAg(e.target.value)}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Turno
                    <select
                      value={periodoAg}
                      onChange={(e) => setPeriodoAg(e.target.value)}
                      className={CLASSE_SELECT_FORM}
                    >
                      <option value="">Não agendado</option>
                      <option value="MANHA">Manhã (08:00 às 12:00)</option>
                      <option value="TARDE">Tarde (13:00 às 18:00)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={checkMaioridade}
                      onChange={(e) => setCheckMaioridade(e.target.checked)}
                      className="size-4"
                    />
                    Sinalizei que deve haver um maior de 18 anos com documento para receber o
                    técnico?
                  </label>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <CardFala titulo="2. Aplicativo Nio">
                    &ldquo;Para finalizar, gostaria de informar que temos o aplicativo Nio. Nele,
                    você pode:{" "}
                    <strong>
                      Acompanhar a internet, Solicitar 2ª via da fatura, Atualizar dados e Pedir
                      suporte.
                    </strong>{" "}
                    O app é essencial, pois você terá tudo na palma da sua mão.&rdquo;
                  </CardFala>
                  <CardFala titulo="3. Modem / Valores" destaque="alerta">
                    &ldquo;Informo que o vendedor não está autorizado a recolher modem ou receber
                    valores em nome da Nio.&rdquo;
                  </CardFala>
                  <CardFala titulo="4. Conferência final">
                    &ldquo;Houve alguma informação que o vendedor passou, que não falamos nessa
                    auditoria?&rdquo;
                  </CardFala>
                </div>

                <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                  Observações da auditoria
                  <textarea
                    value={obs}
                    onChange={(e) => setObs(e.target.value)}
                    rows={3}
                    placeholder="Anote aqui qualquer divergência ou combinação importante…"
                    className="rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground uppercase outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25"
                  />
                </label>
              </div>
            ) : null}

            {/* PASSO 6 — RETORNO AUDITORIA */}
            {passo === "retorno" ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/35 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        Cliente confirmou o resumo no WhatsApp?
                      </span>
                      <Badge
                        tom={
                          venda.cliente_confirmou_auditoria === true
                            ? "positivo"
                            : venda.cliente_confirmou_auditoria === false
                              ? "alerta"
                              : "neutro"
                        }
                      >
                        {venda.cliente_confirmou_auditoria === true
                          ? "Confirmado"
                          : venda.cliente_confirmou_auditoria === false
                            ? "Não confirmado"
                            : "Aguardando"}
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      tamanho="pequeno"
                      variante="contorno"
                      onClick={() => router.refresh()}
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      Atualizar retorno
                    </Button>
                  </div>

                  {venda.protocolo_confirmacao_auditoria ? (
                    <p className="text-xs font-medium text-success">
                      Protocolo:{" "}
                      <code className="rounded bg-success/12 px-1.5 py-0.5 font-mono">
                        {venda.protocolo_confirmacao_auditoria}
                      </code>
                    </p>
                  ) : null}
                  {venda.data_confirmacao_auditoria ? (
                    <p className="text-xs text-muted-foreground">
                      Confirmado em {formatarDataHora(venda.data_confirmacao_auditoria)}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    O.S.
                    <Input
                      value={os}
                      onChange={(e) => setOs(e.target.value)}
                      placeholder="08907507 ou 4-212051254235"
                      className="font-mono tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Data agendamento
                    <Input
                      type="date"
                      value={dataAg}
                      onChange={(e) => setDataAg(e.target.value)}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Turno
                    <select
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

                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="mb-2 text-xs font-semibold text-foreground">
                    Histórico de ligações desta venda ({ligacoes.length})
                  </p>
                  {ligacoes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhuma ligação registrada.</p>
                  ) : (
                    <ul className="divide-y divide-border text-xs">
                      {ligacoes.map((lig) => {
                        const url = resolverUrlGravacaoAuditoria(
                          slug,
                          lig.id,
                          lig.link_gravacao_onedrive,
                          lig.link_gravacao_provedor,
                        );
                        return (
                          <li
                            key={lig.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <span>
                              {formatarDataHora(lig.criado_em)} · <strong>{lig.status || "—"}</strong>{" "}
                              · {formatarDuracao(lig.duracao_segundos)}
                            </span>
                            {url ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-primary hover:underline"
                              >
                                Ouvir gravação
                              </a>
                            ) : (
                              <span className="text-muted-foreground">Sem link ainda</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}

            {/* Rodapé de navegação do passo */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  disabled={idxPassoAtual <= 0}
                  onClick={() => {
                    const ant = PASSOS[idxPassoAtual - 1];
                    if (ant) setPasso(ant.id);
                  }}
                >
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                  Passo anterior
                </Button>

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={conferidos[passo]}
                    onChange={(e) =>
                      setConferidos((prev) => ({ ...prev, [passo]: e.target.checked }))
                    }
                    className="size-4"
                  />
                  Etapa conferida
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendScript}>
                  {pendScript ? (
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-3.5" aria-hidden="true" />
                  )}
                  {pendScript ? "Salvando…" : "Salvar rascunho"}
                </Button>

                {idxPassoAtual < PASSOS.length - 1 ? (
                  <Button
                    type="button"
                    tamanho="pequeno"
                    onClick={() => {
                      setConferidos((prev) => ({ ...prev, [passo]: true }));
                      const prox = PASSOS[idxPassoAtual + 1];
                      if (prox) setPasso(prox.id);
                    }}
                  >
                    Marcar conferido e avançar
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    tamanho="pequeno"
                    onClick={() => {
                      setConferidos((prev) => ({ ...prev, [passo]: true }));
                      setAgErro("");
                      setSemSlotErro("");
                      setModalAgendamento(true);
                    }}
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Aprovar e Cadastrar
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>

        {/* Coluna Direita Sticky: Resumo & Ações */}
        <aside className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs lg:sticky lg:top-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Resumo &amp; Ações</h2>
            <Badge tom={venda.auditor_atual_id ? "marca" : "neutro"}>
              {venda.auditor_atual_nome || "Livre"}
            </Badge>
          </div>

          {/* Resumo vivo do pedido */}
          <dl className="flex flex-col gap-2 border-y border-border py-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Cliente</dt>
              <dd className="truncate font-medium text-foreground" title={clienteNome || undefined}>
                {clienteNome || "—"}
              </dd>
              <dd className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span>{clienteCpf || "—"}</span>
                {clienteCpf ? (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(digitos(clienteCpf));
                        toast.success("CPF/CNPJ copiado.");
                      } catch {
                        toast.error("Não foi possível copiar o CPF/CNPJ.");
                      }
                    }}
                    title="Copiar CPF/CNPJ"
                    className="inline-flex size-5 items-center justify-center rounded hover:bg-muted hover:text-foreground"
                  >
                    <Copy className="size-3" />
                  </button>
                ) : null}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Plano</dt>
              <dd className="truncate font-medium text-foreground">
                {planoNomeTexto}
                {Number.isFinite(valorTotalNum) ? ` · ${formatarMoedaBRL(valorTotalNum)}` : ""}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Telefone fixo</dt>
              <dd className="truncate font-medium text-foreground">
                {temFixo
                  ? temPortabilidade
                    ? `Portab. ${numeroFixoPortabilidade || "—"}`
                    : "Sim (+R$ 30)"
                  : "Não"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Vendedor</dt>
              <dd className="truncate font-medium text-foreground">{venda.vendedor_nome || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Biometria</dt>
              <dd>
                <Badge
                  tom={
                    bioAprovada === true
                      ? "positivo"
                      : bioAprovada === false
                        ? "negativo"
                        : "neutro"
                  }
                >
                  {bioAprovada === true
                    ? "Aprovada"
                    : bioAprovada === false
                      ? "Não aprovada"
                      : "Pendente"}
                </Badge>
              </dd>
            </div>
          </dl>

          {/* Ações rápidas agrupadas */}
          <div className="grid grid-cols-2 gap-1.5">
            <form action={acaoAlocar}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button
                type="submit"
                tamanho="pequeno"
                variante="contorno"
                disabled={pendAlocar}
                className="w-full"
              >
                <UserCheck className="size-3.5" aria-hidden="true" />
                {pendAlocar ? "Alocando…" : "Alocar"}
              </Button>
            </form>
            <form action={acaoLiberar}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button
                type="submit"
                tamanho="pequeno"
                variante="contorno"
                disabled={pendLiberar}
                className="w-full"
              >
                <UserMinus className="size-3.5" aria-hidden="true" />
                {pendLiberar ? "Liberando…" : "Liberar"}
              </Button>
            </form>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setModalLigar(true)}
            >
              <PhoneCall className="size-3.5" aria-hidden="true" />
              Ligar e gravar
            </Button>
            <form action={acaoResumo}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="venda_id" value={venda.id} />
              <Button
                type="submit"
                tamanho="pequeno"
                variante="contorno"
                disabled={pendResumo}
                className="w-full"
              >
                <MessageCircle className="size-3.5 text-success" aria-hidden="true" />
                {pendResumo ? "Enviando…" : "Resumo WPP"}
              </Button>
            </form>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setModalAjuda(true)}
            >
              <LifeBuoy className="size-3.5" aria-hidden="true" />
              Ajuda GC
            </Button>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={!cadastrada}
              title={cadastrada ? "Enviar máscara Sem SLOT" : "Disponível após cadastrar a venda"}
              onClick={() => setModalSemSlot(true)}
            >
              <ShieldAlert className="size-3.5" aria-hidden="true" />
              Sem SLOT
            </Button>
          </div>

          {/* Bloco compacto de Gravações */}
          <div className="rounded-xl border border-border bg-muted/30 p-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <Headphones className="size-3.5" aria-hidden="true" />
              Gravações ({ligacoes.length})
            </p>
            {ligacoes.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhuma ligação registrada.</p>
            ) : (
              <ul className="flex max-h-32 flex-col gap-1.5 overflow-y-auto text-xs">
                {ligacoes.slice(0, 5).map((lig) => {
                  const url = resolverUrlGravacaoAuditoria(
                    slug,
                    lig.id,
                    lig.link_gravacao_onedrive,
                    lig.link_gravacao_provedor,
                  );
                  return (
                    <li
                      key={lig.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1"
                    >
                      <span className="truncate text-muted-foreground tabular-nums">
                        {formatarDuracao(lig.duracao_segundos)} · {lig.status || "—"}
                      </span>
                      {url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 font-medium text-primary hover:underline"
                        >
                          Ouvir
                        </a>
                      ) : (
                        <form action={acaoSyncLig}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="ligacao_id" value={lig.id} />
                          <button
                            type="submit"
                            disabled={pendSyncLig}
                            className="shrink-0 font-medium text-foreground hover:underline disabled:opacity-50"
                          >
                            Sync
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 3 botões de decisão destacados (Desktop) */}
          <div className="hidden flex-col gap-2 border-t border-border pt-3 lg:flex">
            <Button
              type="button"
              onClick={() => {
                setAgErro("");
                setSemSlotErro("");
                setModalAgendamento(true);
              }}
              className="w-full"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Aprovar e Cadastrar
            </Button>
            <Button
              type="button"
              variante="contorno"
              onClick={() => {
                setAuditadaErro("");
                setAuditadaConcluida(false);
                setModalSoAuditar(true);
              }}
              className="w-full"
            >
              Só Auditar
            </Button>
            <Button
              type="button"
              variante="perigo"
              onClick={() => {
                setReproErro("");
                setReproConcluido(null);
                setModalReprovar(true);
              }}
              className="w-full"
            >
              Reprovar / Pendenciar
            </Button>
          </div>
        </aside>
      </div>

      {/* Barra fixa de decisão no Mobile (< lg) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-1.5 border-t border-border bg-card/95 px-3 py-2 backdrop-blur-xs lg:hidden">
        <Button
          type="button"
          tamanho="pequeno"
          variante="perigo"
          onClick={() => {
            setReproErro("");
            setReproConcluido(null);
            setModalReprovar(true);
          }}
        >
          Reprovar
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => {
            setAuditadaErro("");
            setAuditadaConcluida(false);
            setModalSoAuditar(true);
          }}
        >
          Só Auditar
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          className="flex-1"
          onClick={() => {
            setAgErro("");
            setSemSlotErro("");
            setModalAgendamento(true);
          }}
        >
          Aprovar e Cadastrar
        </Button>
      </div>

      {/* MODAL 1 — Reprovar / Pendenciar */}
      <ModalPadrao
        aberto={modalReprovar}
        onAbertoChange={setModalReprovar}
        titulo="Reprovar / Pendenciar Venda"
        subtitulo="Selecione o status real de tratamento. As edições do roteiro serão salvas juntas."
        varianteAcao="perigo"
        rotuloAcao={reproConcluido ? "Fechar" : "Confirmar"}
        loading={pendFinalizar}
        onAcao={reproConcluido ? () => setModalReprovar(false) : confirmarReprovacao}
      >
        {reproConcluido ? (
          <div className="flex flex-col gap-3">
            <p
              role="status"
              className="rounded-lg border border-success/35 bg-success/10 px-3 py-2 text-sm font-medium text-foreground"
            >
              Venda #{venda.id} atualizada para <strong>{reproConcluido}</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
              {proximoVendaId ? (
                <Button asChild tamanho="pequeno">
                  <Link href={`/t/${slug}/auditoria/${proximoVendaId}`}>
                    Ir para a próxima da fila (#{proximoVendaId})
                  </Link>
                </Button>
              ) : null}
              <Button asChild tamanho="pequeno" variante="contorno">
                <Link href={`/t/${slug}/auditoria`}>Voltar à fila</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-foreground">Novo Status *</span>
              <select
                value={reproStatusId}
                onChange={(e) => {
                  setReproStatusId(e.target.value);
                  setReproErro("");
                }}
                className={CLASSE_SELECT_FORM}
              >
                <option value="">Selecione o motivo…</option>
                {statusReprovacao.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nome}
                  </option>
                ))}
              </select>
            </label>

            {exigeAguardandoPagamento ? (
              <div className="flex flex-col gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3">
                <p className="text-xs font-semibold text-warning uppercase">
                  Dados obrigatórios para Aguardando Pagamento
                </p>
                <label className="flex flex-col gap-1 text-xs text-foreground">
                  O.S. * (8 dígitos ou X-12 dígitos)
                  <Input
                    value={os}
                    onChange={(e) => setOs(e.target.value)}
                    placeholder="08907507 ou 4-212051254235"
                    className="font-mono tabular-nums"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-xs text-foreground">
                    Data *
                    <Input type="date" value={dataAg} onChange={(e) => setDataAg(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-foreground">
                    Turno *
                    <select
                      value={periodoAg}
                      onChange={(e) => setPeriodoAg(e.target.value)}
                      className={CLASSE_SELECT_FORM}
                    >
                      <option value="">Selecione</option>
                      <option value="MANHA">Manhã</option>
                      <option value="TARDE">Tarde</option>
                    </select>
                  </label>
                </div>
              </div>
            ) : null}

            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-foreground">Observação</span>
              <textarea
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                rows={3}
                className="rounded-lg border border-input bg-card px-3 py-2 text-sm uppercase"
              />
            </label>

            {reproErro ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {reproErro}
              </p>
            ) : null}
          </div>
        )}
      </ModalPadrao>

      {/* MODAL 2 — Aprovar e Cadastrar (Dados do Agendamento + Sem SLOT integrado) */}
      <ModalPadrao
        aberto={modalAgendamento}
        onAbertoChange={setModalAgendamento}
        titulo="Aprovar e Cadastrar — Dados do Agendamento"
        subtitulo="Aprovando para CADASTRADA. Todas as edições do roteiro serão salvas."
        rotuloAcao="Confirmar e Cadastrar"
        loading={pendFinalizar}
        onAcao={confirmarAprovarCadastrar}
        className="max-w-xl"
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-foreground">
              O.S. * <span className="text-xs text-muted-foreground">(8 dígitos ou X-12 dígitos)</span>
            </span>
            <Input
              value={os}
              onChange={(e) => {
                setOs(e.target.value);
                if (agErro) setAgErro("");
              }}
              placeholder="08907507 ou 4-212051254235"
              className="font-mono tabular-nums"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-foreground">Data *</span>
              <Input type="date" value={dataAg} onChange={(e) => setDataAg(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-foreground">Turno *</span>
              <select
                value={periodoAg}
                onChange={(e) => setPeriodoAg(e.target.value)}
                className={CLASSE_SELECT_FORM}
              >
                <option value="">Selecione</option>
                <option value="MANHA">Manhã (08:00–12:00)</option>
                <option value="TARDE">Tarde (13:00–18:00)</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-foreground">Observações</span>
            <textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              className="rounded-lg border border-input bg-card px-3 py-2 text-sm uppercase"
            />
          </label>

          {/* Opção integrada Sem SLOT */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/35 p-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                checked={incluirSemSlot}
                onChange={(e) => {
                  setIncluirSemSlot(e.target.checked);
                  setSemSlotErro("");
                }}
                className="size-4"
              />
              Agenda disponível não atende o cliente (enviar Sem SLOT junto)
            </label>

            {incluirSemSlot ? (
              <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Data desejada pelo cliente *
                  <Input
                    type="date"
                    value={semSlotData}
                    onChange={(e) => setSemSlotData(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Turno desejado *
                  <select
                    value={semSlotTurno}
                    onChange={(e) => setSemSlotTurno(e.target.value)}
                    className={CLASSE_SELECT_FORM}
                  >
                    <option value="MANHA">Manhã</option>
                    <option value="TARDE">Tarde</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-2">
                  Print do PAP (JPG/PNG/WEBP ≤ 6 MB) *
                  <Input
                    ref={semSlotArquivoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                  />
                </label>
              </div>
            ) : null}

            {semSlotErro ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {semSlotErro}
              </p>
            ) : null}
            {semSlotOk ? (
              <p role="status" className="text-xs font-medium text-success">
                {semSlotOk}
              </p>
            ) : null}
          </div>

          {agErro ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {agErro}
            </p>
          ) : null}
        </div>
      </ModalPadrao>

      {/* MODAL 3 — Venda Aprovada! (Pós-aprovação preservado após refresh) */}
      <ModalPadrao
        aberto={modalAprovada}
        onAbertoChange={setModalAprovada}
        titulo="Venda Aprovada!"
        subtitulo="Copie a mensagem formatada abaixo para enviar no WhatsApp."
        rotuloCancelar="Voltar à fila"
        rotuloAcao={proximoVendaId ? `Próxima da fila (#${proximoVendaId})` : "Voltar à fila"}
        onAcao={() => {
          setModalAprovada(false);
          router.push(
            proximoVendaId
              ? `/t/${slug}/auditoria/${proximoVendaId}`
              : `/t/${slug}/auditoria`,
          );
        }}
      >
        <div className="flex flex-col gap-3">
          {avisoSemSlotPosAprovacao ? (
            <p
              role="status"
              className="rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground"
            >
              {avisoSemSlotPosAprovacao}
            </p>
          ) : null}
          <textarea
            readOnly
            value={mensagemAprovada}
            rows={10}
            className="w-full rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground"
          />
          <Button
            type="button"
            variante="contorno"
            className="w-full"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(mensagemAprovada);
                setMsgCopiada(true);
                toast.success("Mensagem de aprovação copiada.");
                window.setTimeout(() => setMsgCopiada(false), 2000);
              } catch {
                toast.error("Não foi possível copiar a mensagem.");
              }
            }}
          >
            {msgCopiada ? (
              <>
                <Check className="size-4 text-success" aria-hidden="true" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="size-4" aria-hidden="true" />
                Copiar mensagem
              </>
            )}
          </Button>
          <div className="flex justify-end">
            <Link
              href={`/t/${slug}/auditoria`}
              className="text-xs font-medium text-muted-foreground hover:underline"
            >
              Ir para a fila de auditorias
            </Link>
          </div>
        </div>
      </ModalPadrao>

      {/* MODAL 4 — Só Auditar */}
      <ModalPadrao
        aberto={modalSoAuditar}
        onAbertoChange={setModalSoAuditar}
        titulo="Confirmar — Só Auditar"
        subtitulo={`Etapas conferidas: ${totalConferidos}/6. As edições do roteiro serão salvas e o status irá para AUDITADA.`}
        rotuloAcao={auditadaConcluida ? "Fechar" : "Confirmar AUDITADA"}
        loading={pendFinalizar}
        onAcao={auditadaConcluida ? () => setModalSoAuditar(false) : confirmarSoAuditar}
      >
        {auditadaConcluida ? (
          <div className="flex flex-col gap-3">
            <p
              role="status"
              className="rounded-lg border border-success/35 bg-success/10 px-3 py-2 text-sm font-medium text-foreground"
            >
              Venda #{venda.id} marcada como <strong>AUDITADA</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
              {proximoVendaId ? (
                <Button asChild tamanho="pequeno">
                  <Link href={`/t/${slug}/auditoria/${proximoVendaId}`}>
                    Próxima da fila (#{proximoVendaId})
                  </Link>
                </Button>
              ) : null}
              <Button asChild tamanho="pequeno" variante="contorno">
                <Link href={`/t/${slug}/auditoria`}>Voltar à fila</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-foreground">Observação (opcional)</span>
              <textarea
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                rows={3}
                className="rounded-lg border border-input bg-card px-3 py-2 text-sm uppercase"
              />
            </label>
            {auditadaErro ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {auditadaErro}
              </p>
            ) : null}
          </div>
        )}
      </ModalPadrao>

      {/* Modais auxiliares já existentes */}
      <ModalLigar
        slug={slug}
        vendaId={venda.id}
        telefone1={telefone1}
        telefone2={telefone2}
        aberto={modalLigar}
        onFechar={() => setModalLigar(false)}
      />
      <ModalSemSlot
        slug={slug}
        vendaId={venda.id}
        uf={estadoUf}
        telefone={telefone1 || telefone2}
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
