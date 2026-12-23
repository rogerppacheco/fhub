import { redirect } from "next/navigation";

export default async function PaginaDeStatusRedirect({
  params,
}: PageProps<"/t/[slug]/cadastros/status">) {
  const { slug } = await params;
  redirect(`/t/${slug}/governanca?secao=cadastros_gerais&aba=status`);
}
