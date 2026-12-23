import { redirect } from "next/navigation";

export default async function PaginaDePlanosRedirect({
  params,
}: PageProps<"/t/[slug]/cadastros/planos">) {
  const { slug } = await params;
  redirect(`/t/${slug}/governanca?secao=cadastros_gerais&aba=planos`);
}
