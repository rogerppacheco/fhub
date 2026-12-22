import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { ProvedorTema } from "@/components/tema-contexto";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Fhub", template: "%s · Fhub" },
  description: "Plataforma Fhub de gestão comercial para empresas.",
  // Área restrita: nada aqui deve aparecer em buscadores.
  robots: { index: false, follow: false },
};

const SCRIPT_TEMA_INICIAL = `(function(){try{var p=localStorage.getItem("fhub-tema");var e=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(e)document.documentElement.setAttribute("data-theme","dark");else document.documentElement.removeAttribute("data-theme");}catch(_){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA_INICIAL }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ProvedorTema>{children}</ProvedorTema>
      </body>
    </html>
  );
}
