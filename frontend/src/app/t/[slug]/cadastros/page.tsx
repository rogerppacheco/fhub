import { redirect } from "next/navigation";

export default async function PaginaDeCadastrosRedirect({
  params,
}: PageProps<"/t/[slug]/cadastros">) {
  const { slug } = await params;
  redirect(`/t/${slug}/governanca?secao=cadastros_gerais&aba=operadoras`);
}
