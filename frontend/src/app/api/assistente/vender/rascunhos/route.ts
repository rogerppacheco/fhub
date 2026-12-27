import { encaminharAssistente } from "@/lib/assistente-bff";

export async function GET(request: Request) {
  return encaminharAssistente(request, "/api/crm/assistente/vender/rascunhos/", "GET");
}

export async function POST(request: Request) {
  const corpo = await request.json().catch(() => ({}));
  return encaminharAssistente(request, "/api/crm/assistente/vender/rascunhos/", "POST", corpo);
}
