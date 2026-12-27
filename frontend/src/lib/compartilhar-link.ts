export async function compartilharOuCopiar(url: string): Promise<"compartilhado" | "copiado"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    await navigator.share({ title: "Confirmação do pedido", url });
    return "compartilhado";
  }
  await navigator.clipboard.writeText(url);
  return "copiado";
}

export async function copiarLink(url: string): Promise<void> {
  await navigator.clipboard.writeText(url);
}
