import { encaminharAssistente } from "@/lib/assistente-bff";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const pagina = url.searchParams.get("page");
  const sufixo = pagina ? `?page=${encodeURIComponent(pagina)}` : "";
  return encaminharAssistente(request, `/api/crm/assistente/historico/${sufixo}`, "GET");
}

export async function DELETE(request: Request) {
  return encaminharAssistente(request, "/api/crm/assistente/historico/", "DELETE");
}
