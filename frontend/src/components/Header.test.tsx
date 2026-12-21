import type { ReactNode } from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { CartProvider } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import type { SiteConfig } from "@/lib/types";
import Header from "./Header";

// Faixa do topo (todas as paginas). A frase do pedido minimo nao carrega numero
// escrito no codigo: recebe do layout o menor minimo do cadastro (menorMinimo).
// Sem valor valido, a frase sai sem numero.

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

const config = { whatsapp: "5571999999999", telefone: "(71) 99999-9999" } as SiteConfig;

// Textos da faixa do topo, na ordem em que aparecem (sem o espaco que o svg do
// icone deixa antes do texto).
function faixa(menorMinimo?: number | null): string[] {
  const { container } = render(
    <CartUIProvider>
      <CartProvider>
        {menorMinimo === undefined ? (
          <Header config={config} campanhas={[]} />
        ) : (
          <Header config={config} campanhas={[]} menorMinimo={menorMinimo} />
        )}
      </CartProvider>
    </CartUIProvider>,
  );
  return [...container.querySelectorAll(".topbar .rot span")].map((s) => (s.textContent ?? "").trim());
}

afterEach(() => cleanup());

describe("faixa do topo: frase do pedido minimo", () => {
  it("mostra o menor minimo do cadastro", () => {
    expect(faixa(50)).toContain("Pedidos a partir de 50 unidades");
  });

  it("acompanha o cadastro: se o menor minimo passa a ser 100, a frase diz 100", () => {
    const textos = faixa(100);
    expect(textos).toContain("Pedidos a partir de 100 unidades");
    expect(textos.join(" ")).not.toContain("50");
  });

  it("formata o numero como o resto do site", () => {
    expect(faixa(1000)).toContain("Pedidos a partir de 1.000 unidades");
  });

  it("sem valor (API fora do ar ou cadastro sem minimo) a frase sai sem numero", () => {
    for (const semValor of [null, undefined, 0, -5, 12.5, Number.NaN]) {
      const textos = faixa(semValor);
      expect(textos).toContain("Pedido minimo conforme o produto");
      expect(textos.join(" ")).not.toMatch(/a partir de|undefined|NaN|null/);
      cleanup();
    }
  });

  it("nao muda as outras promessas, nem a ordem", () => {
    expect(faixa(50)).toEqual([
      "Fabrica propria ha 27 anos",
      "Pedidos a partir de 50 unidades",
      "Entrega para todo o Brasil",
      "Atoxidade certificada",
    ]);
  });
});
