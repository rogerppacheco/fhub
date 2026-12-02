"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useState, type ReactNode } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Campo, Select, atributosDoCampo } from "@/components/ui/campo";
import { DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { criarEmpresa, salvarAssinatura, salvarDadosDaEmpresa } from "@/lib/acoes-plataforma";
import { CADASTRO_INICIAL, formatarMoeda } from "@/lib/cadastros-modelos";
import {
  SLUG_MAXIMO,
  STATUS_DA_ASSINATURA,
  STATUS_INICIAL_PADRAO,
  sugerirSlug,
  type EmpresaDaPlataforma,
  type EstadoDaPlataforma,
  type PlanoDeAssinatura,
} from "@/lib/plataforma-modelos";

type Acao = (anterior: EstadoDaPlataforma, formulario: FormData) => Promise<EstadoDaPlataforma>;

/** `useActionState` que avisa quem abriu o formulário quando a gravação dá certo. */
function useFormulario(acao: Acao, aoConcluir: (resultado: EstadoDaPlataforma) => void) {
  return useActionState(async (anterior: EstadoDaPlataforma, formulario: FormData) => {
    const resultado = await acao(anterior, formulario);
    if (resultado.ok) aoConcluir(resultado);
    return resultado;
  }, CADASTRO_INICIAL);
}

function Botoes({ enviando, rotulo, emAndamento }: { enviando: boolean; rotulo: string; emAndamento: string }) {
  return (
    <div className="mt-1 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <DialogClose asChild>
        <Button type="button" variante="contorno" disabled={enviando}>
          Cancelar
        </Button>
      </DialogClose>
      <Button type="submit" disabled={enviando}>
        {enviando ? (
          <>
            <LoaderCircle className="animate-spin" aria-hidden="true" />
            {emAndamento}
          </>
        ) : (
          rotulo
        )}
      </Button>
    </div>
  );
}

function Formulario({ acao, children }: { acao: (formulario: FormData) => void; children: ReactNode }) {
  return (
    <form action={acao} noValidate className="mt-5 flex flex-col gap-5">
      {children}
    </form>
  );
}

const DICA_DO_CNPJ = "Com ou sem pontuação.";

function CampoDeCnpj({ estado, atual = "" }: { estado: EstadoDaPlataforma; atual?: string }) {
  const erro = estado.erros?.cnpj;
  return (
    <Campo id="empresa-cnpj" rotulo="CNPJ" opcional dica={DICA_DO_CNPJ} erro={erro}>
      <Input
        {...atributosDoCampo("empresa-cnpj", { dica: DICA_DO_CNPJ, erro })}
        name="cnpj"
        defaultValue={estado.valores?.cnpj ?? atual}
        placeholder="00.000.000/0000-00"
        maxLength={30}
        autoComplete="off"
      />
    </Campo>
  );
}

/** Status oferecidos ao criar: "em atraso" e "cancelada" não fazem sentido para quem acabou de nascer. */
const STATUS_AO_CRIAR = STATUS_DA_ASSINATURA.filter(
  (status) => status.libera || status.valor === STATUS_INICIAL_PADRAO,
);
const DICA_DO_STATUS_INICIAL =
  "Em “Aguardando pagamento” a empresa nasce bloqueada: o gestor entra, mas não usa o sistema até você liberar.";
const DICA_DO_SLUG =
  "Vai para o endereço da empresa e para o usuário do gestor. Não pode ser alterado depois.";

export function FormularioDeNovaEmpresa({
  aoConcluir,
}: {
  aoConcluir: (resultado: EstadoDaPlataforma) => void;
}) {
  const [estado, acao, enviando] = useFormulario(criarEmpresa, aoConcluir);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  // Enquanto ninguém digita no identificador, ele acompanha o nome.
  const [slugManual, setSlugManual] = useState(false);

  return (
    <Formulario acao={acao}>
      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <Campo id="empresa-nome" rotulo="Nome da empresa" erro={estado.erros?.nome}>
        <Input
          {...atributosDoCampo("empresa-nome", { erro: estado.erros?.nome })}
          name="nome"
          value={nome}
          onChange={(evento) => {
            setNome(evento.target.value);
            if (!slugManual) setSlug(sugerirSlug(evento.target.value));
          }}
          maxLength={150}
          autoComplete="off"
          required
          autoFocus
        />
      </Campo>

      <Campo id="empresa-slug" rotulo="Identificador" dica={DICA_DO_SLUG} erro={estado.erros?.slug}>
        <div className="flex">
          <span
            aria-hidden="true"
            className="inline-flex h-11 items-center rounded-l-lg border border-r-0 border-input bg-muted px-3 font-mono text-sm text-muted-foreground"
          >
            /t/
          </span>
          <Input
            {...atributosDoCampo("empresa-slug", { dica: DICA_DO_SLUG, erro: estado.erros?.slug })}
            name="slug"
            value={slug}
            onChange={(evento) => {
              const digitado = evento.target.value.toLowerCase();
              setSlug(digitado);
              setSlugManual(digitado !== "");
            }}
            maxLength={SLUG_MAXIMO}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            className="rounded-l-none font-mono"
          />
        </div>
      </Campo>

      <CampoDeCnpj estado={estado} />

      <Campo
        id="empresa-status-inicial"
        rotulo="Assinatura"
        dica={DICA_DO_STATUS_INICIAL}
        erro={estado.erros?.assinatura_status}
      >
        <Select
          {...atributosDoCampo("empresa-status-inicial", {
            dica: DICA_DO_STATUS_INICIAL,
            erro: estado.erros?.assinatura_status,
          })}
          name="assinatura_status"
          defaultValue={estado.valores?.assinatura_status ?? STATUS_INICIAL_PADRAO}
        >
          {STATUS_AO_CRIAR.map((status) => (
            <option key={status.valor} value={status.valor}>
              {status.rotulo}
            </option>
          ))}
        </Select>
      </Campo>

      <Botoes enviando={enviando} rotulo="Criar empresa" emAndamento="Criando…" />
    </Formulario>
  );
}

type FormularioDaEmpresaProps = { empresa: EmpresaDaPlataforma; aoConcluir: () => void };

export function FormularioDeDados({ empresa, aoConcluir }: FormularioDaEmpresaProps) {
  const [estado, acao, enviando] = useFormulario(salvarDadosDaEmpresa, aoConcluir);

  return (
    <Formulario acao={acao}>
      <input type="hidden" name="slug" value={empresa.slug} />
      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <Campo id="empresa-nome" rotulo="Nome da empresa" erro={estado.erros?.nome}>
        <Input
          {...atributosDoCampo("empresa-nome", { erro: estado.erros?.nome })}
          name="nome"
          defaultValue={estado.valores?.nome ?? empresa.nome}
          maxLength={150}
          autoComplete="off"
          required
          autoFocus
        />
      </Campo>

      <CampoDeCnpj estado={estado} atual={empresa.cnpj} />

      <p className="text-[13px] leading-5 text-muted-foreground">
        Identificador: <span className="font-mono text-foreground">{empresa.slug}</span>. Ele
        faz parte dos endereços que a equipe já usa e não pode ser alterado.
      </p>

      <Botoes enviando={enviando} rotulo="Salvar" emAndamento="Salvando…" />
    </Formulario>
  );
}

const DICA_DO_STATUS =
  "“Período de teste” e “Ativa” liberam o acesso; as demais situações bloqueiam os usuários da empresa.";

export function FormularioDeAssinatura({
  empresa,
  planos,
  aoConcluir,
}: FormularioDaEmpresaProps & { planos: PlanoDeAssinatura[] }) {
  const [estado, acao, enviando] = useFormulario(salvarAssinatura, aoConcluir);
  const { assinatura } = empresa;

  // Plano inativo só continua na lista se já for o da empresa.
  const planosOferecidos = planos.filter((plano) => plano.ativo || plano.id === assinatura?.plano);
  // A Matriz opera a plataforma: a assinatura dela não pode bloquear o acesso.
  const statusOferecidos = empresa.matriz
    ? STATUS_DA_ASSINATURA.filter((status) => status.libera)
    : STATUS_DA_ASSINATURA;

  return (
    <Formulario acao={acao}>
      <input type="hidden" name="slug" value={empresa.slug} />
      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <Campo id="assinatura-plano" rotulo="Plano" erro={estado.erros?.assinatura_plano}>
        <Select
          {...atributosDoCampo("assinatura-plano", { erro: estado.erros?.assinatura_plano })}
          name="assinatura_plano"
          defaultValue={estado.valores?.assinatura_plano ?? String(assinatura?.plano ?? "")}
          required
        >
          <option value="" disabled>
            Escolha…
          </option>
          {planosOferecidos.map((plano) => (
            <option key={plano.id} value={plano.id}>
              {plano.nome} — {formatarMoeda(plano.preco_mensal)}/mês, até {plano.max_usuarios}{" "}
              usuários{plano.ativo ? "" : " (inativo)"}
            </option>
          ))}
        </Select>
      </Campo>

      <div className="grid gap-5 sm:grid-cols-2">
        <Campo id="assinatura-status" rotulo="Situação" erro={estado.erros?.assinatura_status}>
          <Select
            {...atributosDoCampo("assinatura-status", {
              dica: DICA_DO_STATUS,
              erro: estado.erros?.assinatura_status,
            })}
            name="assinatura_status"
            defaultValue={estado.valores?.assinatura_status ?? assinatura?.status ?? ""}
            required
          >
            <option value="" disabled>
              Escolha…
            </option>
            {statusOferecidos.map((status) => (
              <option key={status.valor} value={status.valor}>
                {status.rotulo}
              </option>
            ))}
          </Select>
        </Campo>

        <Campo id="assinatura-vencimento" rotulo="Vencimento" erro={estado.erros?.assinatura_vencimento}>
          <Input
            {...atributosDoCampo("assinatura-vencimento", { erro: estado.erros?.assinatura_vencimento })}
            type="date"
            name="assinatura_vencimento"
            defaultValue={estado.valores?.assinatura_vencimento ?? assinatura?.data_vencimento ?? ""}
            required
          />
        </Campo>
      </div>

      <p id="assinatura-status-dica" className="text-[13px] leading-5 text-muted-foreground">
        {DICA_DO_STATUS} O vencimento e o limite de usuários do plano são só informativos: o
        Fhub não bloqueia nem cobra sozinho.
      </p>

      <Botoes enviando={enviando} rotulo="Salvar" emAndamento="Salvando…" />
    </Formulario>
  );
}
