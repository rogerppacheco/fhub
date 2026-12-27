import QRCode from "qrcode";

/** Gera o QR no próprio navegador. O link não sai para serviço externo. */
export async function qrSvgLocal(texto: string): Promise<string> {
  return QRCode.toString(texto, { type: "svg", margin: 1, width: 192 });
}
