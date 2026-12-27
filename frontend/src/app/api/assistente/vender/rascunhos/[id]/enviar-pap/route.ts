import { encaminharAssistente } from "@/lib/assistente-bff";

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  const corpo = await request.json().catch(() => ({}));
  return encaminharAssistente(
    request,
    `/api/crm/assistente/vender/rascunhos/${id}/enviar-pap/`,
    "POST",
    corpo,
  );
}
