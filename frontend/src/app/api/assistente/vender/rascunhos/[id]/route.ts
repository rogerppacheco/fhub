import { encaminharAssistente } from "@/lib/assistente-bff";

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  return encaminharAssistente(request, `/api/crm/assistente/vender/rascunhos/${id}/`, "GET");
}

export async function PATCH(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  const corpo = await request.json().catch(() => ({}));
  return encaminharAssistente(request, `/api/crm/assistente/vender/rascunhos/${id}/`, "PATCH", corpo);
}

export async function DELETE(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { id } = await contexto.params;
  return encaminharAssistente(request, `/api/crm/assistente/vender/rascunhos/${id}/`, "DELETE");
}
