import { redirect } from "next/navigation";

export default async function PaginaDeUsuariosRedirect({
  params,
}: PageProps<"/t/[slug]/usuarios">) {
  const { slug } = await params;
  redirect(`/t/${slug}/governanca?secao=usuarios`);
}
