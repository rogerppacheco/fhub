"use client";

import { useActionState, useMemo, useState } from "react";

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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirCampanha,
  excluirCidadeOferta,
  excluirComissaoOperadora,
  excluirFaixaComissao,
  excluirLancamentoFinanceiro,
  salvarCampanha,
  salvarCidadeOferta,
  salvarComissaoOperadora,
  salvarFaixaComissao,
  salvarLancamentoFinanceiro,
  salvarMatrizComissao,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};
const CLASSE_SELECT =
  "h-control-form rounded-md border border-input bg-card px-3 text-sm";

const ABAS = [
  { valor: "regras-faixa", rotulo: "Regras por faixa" },
  { valor: "vendedores", rotulo: "Vendedores" },
  { valor: "cidades", rotulo: "Cidades oferta" },
  { valor: "operadora", rotulo: "Recebimento operadora" },
  { valor: "campanhas", rotulo: "Campanhas" },
  { valor: "lancamentos", rotulo: "Lançamentos" },
  { valor: "isencao", rotulo: "Isenção boleto" },
];

type Props = {
  slug: string;
  aba: string;
  faixas: Array<Record<string, unknown>>;
  matriz: Record<string, unknown> | null;
  configsVendedor: Array<Record<string, unknown>>;
  cidades: Array<Record<string, unknown>>;
  comissoesOperadora: Array<Record<string, unknown>>;
  campanhas: Array<Record<string, unknown>>;
  lancamentos: Array<Record<string, unknown>>;
  planos: Array<Record<string, unknown>>;
  usuarios: Array<Record<string, unknown>>;
  isencao: Record<string, unknown> | null;
};

export function SecaoComissionamento(props: Props) {
  const aba = ABAS.some((a) => a.valor === props.aba) ? props.aba : "regras-faixa";
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Comissionamento</h2>
      <SubtabsGovernanca slug={props.slug} secao="comissionamento" abas={ABAS} aba={aba} />
      {aba === "regras-faixa" ? <AbaFaixas {...props} /> : null}
      {aba === "vendedores" ? <AbaVendedores {...props} /> : null}
      {aba === "cidades" ? <AbaCidades {...props} /> : null}
      {aba === "operadora" ? <AbaOperadora {...props} /> : null}
      {aba === "campanhas" ? <AbaCampanhas {...props} /> : null}
      {aba === "lancamentos" ? <AbaLancamentos {...props} /> : null}
      {aba === "isencao" ? <SecaoIsencao slug={props.slug} config={props.isencao} /> : null}
    </div>
  );
}

function AbaFaixas({ slug, faixas, matriz }: Props) {
  const [estFaixa, acaoFaixa, pendFaixa] = useActionState(salvarFaixaComissao, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirFaixaComissao, INICIAL);
  const [estMatriz, acaoMatriz, pendMatriz] = useActionState(salvarMatrizComissao, INICIAL);
  const planos = (matriz?.planos as Array<Record<string, unknown>> | undefined) ?? [];
  const faixasMatriz = (matriz?.faixas as Array<Record<string, unknown>> | undefined) ?? faixas;

  const [rascunho, setRascunho] = useState(() =>
    JSON.stringify(
      faixasMatriz.map((f) => ({
        id: f.id,
        perfil: f.perfil,
        vendedor_id: f.vendedor_id,
        finalidade: f.finalidade,
        faixa_nome: f.faixa_nome,
        min_vendas: f.min_vendas,
        max_vendas: f.max_vendas,
        valores_por_plano: f.valores_por_plano ?? {},
      })),
    ),
  );

  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado
        erro={estFaixa.erro || estExcluir.erro || estMatriz.erro}
        ok={estFaixa.ok || estExcluir.ok || estMatriz.ok}
        detalhe={estFaixa.detalhe || estExcluir.detalhe || estMatriz.detalhe}
      />

      <AreaTabela className="max-h-64 flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Faixa</Th>
              <Th>Perfil</Th>
              <Th>Intervalo</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {faixas.map((f) => (
              <LinhaTabela key={String(f.id)}>
                <Td className="font-medium">{String(f.faixa_nome)}</Td>
                <Td>{String(f.perfil || f.vendedor_username || "—")}</Td>
                <Td className="tabular-nums">
                  {String(f.min_vendas)}–{String(f.max_vendas)}
                </Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(f.id)}
                      action={acaoExcluir}
                      pendente={pendExcluir}
                      titulo="Excluir faixa"
                      aviso="A faixa de comissão será removida."
                    />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      <form action={acaoFaixa} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-3">
        <h3 className="sm:col-span-3 text-sm font-semibold">Nova faixa</h3>
        <input type="hidden" name="slug" value={slug} />
        <Input name="faixa_nome" placeholder="Nome da faixa" required />
        <select name="perfil" defaultValue="Vendedor" className={CLASSE_SELECT}>
          <option value="Vendedor">Vendedor</option>
          <option value="Supervisor">Supervisor</option>
          <option value="">Individual</option>
        </select>
        <select name="finalidade" defaultValue="COMISSAO" className={CLASSE_SELECT}>
          <option value="COMISSAO">Comissão</option>
          <option value="ADIANTAMENTO">Adiantamento</option>
        </select>
        <Input name="min_vendas" type="number" placeholder="Mín" defaultValue="0" />
        <Input name="max_vendas" type="number" placeholder="Máx" defaultValue="99999" />
        <Button type="submit" tamanho="pequeno" disabled={pendFaixa} className="sm:col-span-3 sm:w-fit">
          Adicionar faixa
        </Button>
      </form>

      {planos.length > 0 ? (
        <div className="rounded-lg border border-border bg-card p-3">
          <p className="mb-2 text-sm font-semibold">Matriz faixa × plano</p>
          <p className="mb-2 text-xs text-muted-foreground">
            Edite o JSON das faixas (valores_por_plano) e salve. Planos:{" "}
            {planos.map((p) => `${p.id}=${p.nome}`).join(", ")}
          </p>
          <form action={acaoMatriz} className="flex flex-col gap-2">
            <input type="hidden" name="slug" value={slug} />
            <textarea
              name="faixas_json"
              rows={10}
              value={rascunho}
              onChange={(e) => setRascunho(e.target.value)}
              className="rounded-md border border-input bg-card px-3 py-2 font-mono text-xs"
            />
            <Button type="submit" tamanho="pequeno" disabled={pendMatriz} className="w-fit">
              {pendMatriz ? "Salvando…" : "Salvar matriz"}
            </Button>
          </form>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Matriz indisponível ou sem planos ativos.</p>
      )}
    </div>
  );
}

function AbaVendedores({ configsVendedor }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        Configurações de comissão por vendedor (mês atual / padrão). Edição em lote avançada fica
        disponível via API <code>/api/crm/config-comissao-vendedor/salvar-mes/</code>.
      </p>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Usuário</Th>
              <Th>Perfil</Th>
              <Th>Manual</Th>
              <Th>Ano/Mês</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {configsVendedor.map((c, i) => (
              <LinhaTabela key={String(c.id ?? i)}>
                <Td>{String(c.username ?? c.usuario_id ?? "—")}</Td>
                <Td>{String(c.perfil_comissao ?? "—")}</Td>
                <Td>{c.usar_valor_manual ? "Sim" : "Não"}</Td>
                <Td>{c.ano && c.mes ? `${c.ano}/${c.mes}` : "Padrão"}</Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
      {configsVendedor.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">Sem configs.</p>
      ) : null}
    </div>
  );
}

function AbaCidades({ slug, cidades }: Props) {
  const [est, acao, pend] = useActionState(salvarCidadeOferta, INICIAL);
  const [estEx, acaoEx, pendEx] = useActionState(excluirCidadeOferta, INICIAL);
  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <form action={acao} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="uf" placeholder="UF" maxLength={2} required className="w-20" />
        <Input name="municipio" placeholder="Município" required className="max-w-xs" />
        <label className="flex h-control-form items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" value="1" defaultChecked /> Ativa
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          Adicionar
        </Button>
      </form>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>UF</Th>
              <Th>Município</Th>
              <Th>Situação</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {cidades.map((c) => (
              <LinhaTabela key={String(c.id)}>
                <Td>{String(c.uf)}</Td>
                <Td>{String(c.municipio)}</Td>
                <Td>{c.ativo === false ? "Inativa" : "Ativa"}</Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(c.id)}
                      action={acaoEx}
                      pendente={pendEx}
                      titulo="Excluir cidade"
                      aviso="A cidade de oferta será removida."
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
  const [estEx, acaoEx, pendEx] = useActionState(excluirComissaoOperadora, INICIAL);
  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <form action={acao} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-3">
        <input type="hidden" name="slug" value={slug} />
        <select name="plano" required className={CLASSE_SELECT}>
          <option value="">Plano…</option>
          {planos.map((p) => (
            <option key={String(p.id)} value={String(p.id)}>
              {String(p.nome)}
            </option>
          ))}
        </select>
        <Input name="valor_base" placeholder="Valor base" defaultValue="0" />
        <Input name="bonus_transicao" placeholder="Bônus transição" defaultValue="0" />
        <Input name="data_inicio_bonus" type="date" />
        <Input name="data_fim_bonus" type="date" />
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          Salvar
        </Button>
      </form>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Plano</Th>
              <Th>Base</Th>
              <Th>Bônus</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {comissoesOperadora.map((c) => (
              <LinhaTabela key={String(c.id)}>
                <Td className="font-medium">{String(c.plano_nome ?? c.plano)}</Td>
                <Td className="tabular-nums">{String(c.valor_base)}</Td>
                <Td className="tabular-nums">{String(c.bonus_transicao)}</Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(c.id)}
                      action={acaoEx}
                      pendente={pendEx}
                      titulo="Excluir recebimento"
                      aviso="O recebimento da operadora será removido."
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

function AbaCampanhas({ slug, campanhas }: Props) {
  const [est, acao, pend] = useActionState(salvarCampanha, INICIAL);
  const [estEx, acaoEx, pendEx] = useActionState(excluirCampanha, INICIAL);
  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <form action={acao} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="nome" placeholder="Nome" required className="sm:col-span-2" />
        <Input name="data_inicio" type="date" />
        <Input name="data_fim" type="date" />
        <Input name="meta_vendas" type="number" placeholder="Meta vendas" defaultValue="0" />
        <Input name="valor_premio" placeholder="Prêmio" defaultValue="0" />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="ativo" value="1" defaultChecked /> Ativa
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pend} className="sm:col-span-2 sm:w-fit">
          Adicionar campanha
        </Button>
      </form>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Campanha</Th>
              <Th>Período</Th>
              <Th>Situação</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {campanhas.map((c) => (
              <LinhaTabela key={String(c.id)}>
                <Td className="font-medium">{String(c.nome)}</Td>
                <Td>
                  {String(c.data_inicio ?? "—")} → {String(c.data_fim ?? "—")}
                </Td>
                <Td>{c.ativo === false ? "Inativa" : "Ativa"}</Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(c.id)}
                      action={acaoEx}
                      pendente={pendEx}
                      titulo="Excluir campanha"
                      aviso="A campanha será removida."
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

function AbaLancamentos({ slug, lancamentos, usuarios }: Props) {
  const [est, acao, pend] = useActionState(salvarLancamentoFinanceiro, INICIAL);
  const [estEx, acaoEx, pendEx] = useActionState(excluirLancamentoFinanceiro, INICIAL);
  const ativos = useMemo(
    () => usuarios.filter((u) => u.is_active !== false),
    [usuarios],
  );
  return (
    <div className="flex flex-col gap-2">
      <MensagemEstado erro={est.erro || estEx.erro} ok={est.ok || estEx.ok} detalhe={est.detalhe || estEx.detalhe} />
      <form action={acao} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
        <input type="hidden" name="slug" value={slug} />
        <select name="usuario" required className={CLASSE_SELECT}>
          <option value="">Colaborador…</option>
          {ativos.map((u) => (
            <option key={String(u.id)} value={String(u.id)}>
              {String(u.nome_completo || u.username || u.id)}
            </option>
          ))}
        </select>
        <select name="tipo" required className={CLASSE_SELECT}>
          <option value="DESCONTO">Desconto avulso</option>
          <option value="ADIANTAMENTO_CNPJ">Adiantamento CNPJ</option>
          <option value="ADIANTAMENTO_COMISSAO">Adiantamento comissão</option>
          <option value="BONUS_PREMIACAO">Bônus/Premiação</option>
        </select>
        <Input name="data" type="date" required />
        <Input name="valor" placeholder="Valor" required />
        <Input name="descricao" placeholder="Descrição" required className="sm:col-span-2" />
        <Button type="submit" tamanho="pequeno" disabled={pend} className="sm:col-span-2 sm:w-fit">
          Registrar
        </Button>
      </form>
      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Data</Th>
              <Th>Colaborador</Th>
              <Th>Tipo</Th>
              <Th>Valor</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {lancamentos.map((l) => (
              <LinhaTabela key={String(l.id)}>
                <Td className="whitespace-nowrap">{String(l.data)}</Td>
                <Td>{String(l.usuario_nome ?? l.usuario)}</Td>
                <Td>{String(l.tipo)}</Td>
                <Td className="tabular-nums">R$ {String(l.valor)}</Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(l.id)}
                      action={acaoEx}
                      pendente={pendEx}
                      titulo="Excluir lançamento"
                      aviso="O lançamento financeiro será removido."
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
