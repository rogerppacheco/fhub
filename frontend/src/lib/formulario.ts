/** Estado devolvido pelas Server Actions de formulário (`useActionState`). */
export type EstadoDoFormulario = {
  erro?: string;
  /** Valores a recolocar nos campos depois de um erro (nunca senhas). */
  valores?: Record<string, string>;
};

export const ESTADO_INICIAL: EstadoDoFormulario = {};

export const DESTINO_PADRAO = "/empresas";
export const TAMANHO_MINIMO_DA_SENHA = 8;

/**
 * Destino depois do login, vindo do parâmetro `proximo` da URL.
 *
 * Só aceita caminho interno ("/t/acme"): endereço absoluto, "//host" e
 * "/\host" levariam o usuário recém-autenticado para outro site.
 */
export function destinoSeguro(valor: unknown) {
  if (typeof valor !== "string") return DESTINO_PADRAO;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) {
    return DESTINO_PADRAO;
  }
  // Login de novo não faz sentido; "/sair" encerraria a sessão recém-aberta.
  const caminho = valor.split(/[?#]/)[0];
  if (caminho === "/" || caminho === "/login" || caminho === "/sair") return DESTINO_PADRAO;
  return valor;
}
