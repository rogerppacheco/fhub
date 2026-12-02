"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea, atributosDoCampo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { criarVenda } from "@/lib/acoes-vendas";
import type { FormaDePagamento, Plano } from "@/lib/cadastros-modelos";
import { VENDA_INICIAL, type EstadoDaVenda } from "@/lib/vendas-modelos";

type Prefill = {
  cliente_cpf_cnpj?: string;
  cliente_nome_razao_social?: string;
  cliente_email?: string;
  telefone1?: string;
  telefone2?: string;
};

type Props = {
  slug: string;
  planos: Plano[];
  formas: FormaDePagamento[];
  prefill?: Prefill;
};

export function FormularioDeVenda({ slug, planos, formas, prefill }: Props) {
  const router = useRouter();
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDaVenda, formulario: FormData) => criarVenda(anterior, formulario),
    VENDA_INICIAL,
  );

  useEffect(() => {
    if (estado.ok && estado.id) {
      router.replace(`/t/${slug}/vendas/${estado.id}`);
    }
  }, [estado, router, slug]);

  const planosAtivos = planos.filter((plano) => plano.ativo !== false);
  const formasAtivas = formas.filter((forma) => forma.ativo !== false);
  const valor = (campo: string, fallback = "") => estado.valores?.[campo] ?? fallback;

  return (
    <form action={acao} noValidate className="flex max-w-2xl flex-col gap-6">
      <input type="hidden" name="slug" value={slug} />

      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Cliente</h2>
        <Campo id="venda-cpf" rotulo="CPF/CNPJ" erro={estado.erros?.cliente_cpf_cnpj}>
          <Input
            {...atributosDoCampo("venda-cpf", { erro: estado.erros?.cliente_cpf_cnpj })}
            name="cliente_cpf_cnpj"
            defaultValue={valor("cliente_cpf_cnpj", prefill?.cliente_cpf_cnpj ?? "")}
            inputMode="numeric"
            maxLength={18}
            autoComplete="off"
            required
            autoFocus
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
              prefill?.cliente_nome_razao_social ?? "",
            )}
            maxLength={255}
            autoComplete="organization"
            required
          />
        </Campo>
        <Campo id="venda-email" rotulo="E-mail" opcional erro={estado.erros?.cliente_email}>
          <Input
            {...atributosDoCampo("venda-email", { erro: estado.erros?.cliente_email })}
            type="email"
            name="cliente_email"
            defaultValue={valor("cliente_email", prefill?.cliente_email ?? "")}
            autoComplete="email"
          />
        </Campo>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="venda-tel1" rotulo="Telefone 1" erro={estado.erros?.telefone1}>
            <Input
              {...atributosDoCampo("venda-tel1", { erro: estado.erros?.telefone1 })}
              name="telefone1"
              defaultValue={valor("telefone1", prefill?.telefone1 ?? "")}
              inputMode="tel"
              placeholder="11999999999"
              maxLength={20}
              required
            />
          </Campo>
          <Campo id="venda-tel2" rotulo="Telefone 2" erro={estado.erros?.telefone2}>
            <Input
              {...atributosDoCampo("venda-tel2", { erro: estado.erros?.telefone2 })}
              name="telefone2"
              defaultValue={valor("telefone2", prefill?.telefone2 ?? "")}
              inputMode="tel"
              placeholder="11988888888"
              maxLength={20}
              required
            />
          </Campo>
        </div>
      </section>

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Comercial</h2>
        <Campo id="venda-plano" rotulo="Plano" opcional erro={estado.erros?.plano}>
          <Select
            {...atributosDoCampo("venda-plano", { erro: estado.erros?.plano })}
            name="plano"
            defaultValue={valor("plano")}
          >
            <option value="">Sem plano por enquanto</option>
            {planosAtivos.map((plano) => (
              <option key={plano.id} value={plano.id}>
                {plano.operadora_nome} — {plano.nome}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo
          id="venda-pagamento"
          rotulo="Forma de pagamento"
          opcional
          erro={estado.erros?.forma_pagamento}
        >
          <Select
            {...atributosDoCampo("venda-pagamento", { erro: estado.erros?.forma_pagamento })}
            name="forma_pagamento"
            defaultValue={valor("forma_pagamento")}
          >
            <option value="">Não informado</option>
            {formasAtivas.map((forma) => (
              <option key={forma.id} value={forma.id}>
                {forma.nome}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo id="venda-obs" rotulo="Observações" opcional erro={estado.erros?.observacoes}>
          <Textarea
            {...atributosDoCampo("venda-obs", { erro: estado.erros?.observacoes })}
            name="observacoes"
            defaultValue={valor("observacoes")}
            rows={4}
          />
        </Campo>
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild variante="contorno" disabled={enviando}>
          <Link href={`/t/${slug}/vendas`}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <LoaderCircle className="animate-spin" aria-hidden="true" />
              Salvando…
            </>
          ) : (
            "Registrar venda"
          )}
        </Button>
      </div>
    </form>
  );
}
