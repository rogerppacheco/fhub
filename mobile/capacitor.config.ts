import type { CapacitorConfig } from "@capacitor/cli";

const URL_PRODUCAO = "https://fhub.app.br";

/**
 * Override só para teste local controlado.
 * HTTP é recusado: o shell de produção permanece em HTTPS.
 */
function urlDoServidor(): string {
  const override = process.env.CAPACITOR_SERVER_URL?.trim();
  if (!override) return URL_PRODUCAO;
  if (!override.startsWith("https://")) return URL_PRODUCAO;
  return override.replace(/\/+$/, "");
}

const servidor = urlDoServidor();
const hostOverride = new URL(servidor).hostname;

const config: CapacitorConfig = {
  appId: "br.app.fhub.mobile",
  appName: "Fhub",
  webDir: "www",
  backgroundColor: "#F8FAFC",
  loggingBehavior: "debug",
  android: {
    // Release não habilita inspeção remota. O padrão do Capacitor já restringe isso ao debug.
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
  },
  server: {
    url: servidor,
    cleartext: false,
    androidScheme: "https",
    errorPath: "offline.html",
    // Hosts do próprio Fhub. Qualquer outro domínio, tel: e mailto: abrem fora da WebView.
    allowNavigation: Array.from(
      new Set(["fhub.app.br", "www.fhub.app.br", "api.fhub.app.br", hostOverride]),
    ),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      launchAutoHide: true,
      backgroundColor: "#F8FAFC",
      showSpinner: false,
    },
  },
};

export default config;
