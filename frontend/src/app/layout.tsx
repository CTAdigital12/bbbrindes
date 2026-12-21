import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import "./design-system.css";
import { CartProvider } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import CartDrawer from "@/components/CartDrawer";
import ExitPopup from "@/components/ExitPopup";
import UtmCapture from "@/components/UtmCapture";

// Fonte da identidade da Joy. Expoe --font-poppins (usada no tailwind.config)
// e aplica Poppins no body (a classe vence o seletor de elemento do design-system.css).
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-poppins",
});
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { getConfig, getCategorias, getCampanhas } from "@/lib/content";
import { getMenorMinimoDoSite } from "@/lib/produtos";
import { CategoriasProvider } from "@/lib/categorias-context";
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "BB Brindes - Brindes corporativos personalizados",
    template: "%s | BB Brindes",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "pt_BR",
    title: "BB Brindes - Brindes corporativos personalizados",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "BB Brindes - Brindes corporativos personalizados",
    description: SITE_DESCRIPTION,
  },
};

// Dados estruturados da organizacao (site inteiro), para o Google entender a marca.
const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Configuracoes do site (contato, redes, selos, blurb) e categorias do Payload,
  // com fallback no mock. Buscadas aqui (server): config vai pro Header/Footer e as
  // categorias entram no CategoriasProvider pra todo componente client ler a lista
  // do admin (menu, filtro do catalogo, cards, PDP). menorMinimo (menor pedido
  // minimo do cadastro) alimenta a frase da faixa do topo; null = frase sem numero.
  const [config, categorias, campanhas, menorMinimo] = await Promise.all([
    getConfig(),
    getCategorias(),
    getCampanhas(),
    getMenorMinimoDoSite(),
  ]);
  return (
    <html lang="pt-BR">
      <body className={`${poppins.variable} ${poppins.className} flex min-h-screen flex-col`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd) }}
        />
        <CartProvider>
          <CartUIProvider>
            <CategoriasProvider categorias={categorias}>
              <Header config={config} campanhas={campanhas} menorMinimo={menorMinimo} />
              <main className="flex-1">{children}</main>
              <Footer config={config} />
              <CartDrawer />
              <ExitPopup />
              <UtmCapture />
            </CategoriasProvider>
          </CartUIProvider>
        </CartProvider>
      </body>
    </html>
  );
}
