import { encaminharAssistente } from "@/lib/assistente-bff";

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  return encaminharAssistente(
    request,
    `/api/crm/assistente/vender/rascunhos/${id}/gerar-confirmacao/`,
    "POST",
    {},
  );
}
