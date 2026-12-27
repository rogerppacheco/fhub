import { encaminharAssistente } from "@/lib/assistente-bff";

type Contexto = { params: Promise<{ id: string }> };

export async function GET(request: Request, contexto: Contexto) {
  const { id } = await contexto.params;
  if (!/^\d+$/.test(id)) {
    return Response.json({ detail: "Consulta não encontrada." }, { status: 404 });
  }
  return encaminharAssistente(request, `/api/crm/assistente/jobs/${id}/`, "GET");
}
