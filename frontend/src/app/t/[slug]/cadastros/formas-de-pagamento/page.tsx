import { redirect } from "next/navigation";

export default async function PaginaDeFormasRedirect({
  params,
}: PageProps<"/t/[slug]/cadastros/formas-de-pagamento">) {
  const { slug } = await params;
  redirect(`/t/${slug}/governanca?secao=cadastros_gerais&aba=formas-pagamento`);
}
