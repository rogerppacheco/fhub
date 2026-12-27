import { encaminharAssistente } from "@/lib/assistente-bff";

export async function GET(request: Request) {
  return encaminharAssistente(request, "/api/crm/assistente/confirmacoes/", "GET");
}

export async function POST(request: Request) {
  const corpo = await request.json().catch(() => ({}));
  return encaminharAssistente(request, "/api/crm/assistente/confirmacoes/", "POST", corpo);
}
