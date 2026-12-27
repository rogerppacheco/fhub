import { encaminharAssistente } from "@/lib/assistente-bff";

export async function GET(request: Request) {
  return encaminharAssistente(request, "/api/crm/assistente/vender/opcoes/", "GET");
}
