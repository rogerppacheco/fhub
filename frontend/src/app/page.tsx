import { redirect } from "next/navigation";

/**
 * A raiz não tem conteúdo próprio. O `proxy.ts` já encaminha quem chega aqui
 * (login ou escolha da empresa); este redirecionamento cobre o caso de a página
 * ser renderizada sem passar por ele.
 */
export default function Raiz() {
  redirect("/empresas");
}
