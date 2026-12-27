import { Suspense } from "react";

import { PaginaConfirmarCliente } from "./pagina-cliente";

async function ConteudoConfirmacao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PaginaConfirmarCliente token={token} />;
}

export default function PaginaConfirmar({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-[#F8FAFC] px-4 py-8 font-[family-name:var(--font-inter)]">
          <p className="text-sm text-slate-600">Carregando confirmação…</p>
        </main>
      }
    >
      <ConteudoConfirmacao params={params} />
    </Suspense>
  );
}
