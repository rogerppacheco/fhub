import { encaminharAssistente } from "@/lib/assistente-bff";

export async function POST(request: Request) {
  let corpo: unknown = {};
  try {
    corpo = await request.json();
  } catch {
    corpo = {};
  }
  return encaminharAssistente(request, "/api/crm/assistente/executar/", "POST", corpo);
}
