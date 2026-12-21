import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { CartProvider, CROMIA, type ItemOrcamento } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import { CategoriasProvider } from "@/lib/categorias-context";
import type { Produto } from "@/lib/types";
import ProdutoView from "./ProdutoView";

// PDP de produto SO CROMIA (sem numero de cores, com Cromia; ex.: 1148). O catalogo
// do CRM so tem a linha Cromia: a PDP tem que adicionar o item como Cromia SEM o
// cliente clicar em nada na impressao, e sem oferecer "Sem impressao". A PDP nao foi
// alterada: quem resolve e o SeletorCoresImpressao, que grava a Cromia ao montar.

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

const STORAGE_KEY = "bbbrindes:orcamento";

function produtoSoCromia(): Produto {
  const cores = [{ nome: "cromia digital", codigo: "01", hex: "#cbd5e1" }];
  return {
    slug: "chaveiro-1148",
    nome: "Chaveiro 1148",
    categoria: "chaveiros",
    descricao: "Chaveiro",
    material: "PS",
    aplicacoes: [],
    cores,
    variacao: {
      base: { naoPreencher: false, cores },
      acessorio: { naoPreencher: true, cores: [] },
      combinacoes: [],
    },
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: [],
    coresImpressaoMax: 0,
    temCromia: true,
  };
}

function lerCarrinho() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as ItemOrcamento[]) : [];
}

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe("PDP produto so Cromia", () => {
  it("o seletor de impressao so tem 'Cromia', ja selecionada", () => {
    render(
      <CategoriasProvider categorias={[]}>
        <CartUIProvider>
          <CartProvider>
            <ProdutoView produto={produtoSoCromia()} />
          </CartProvider>
        </CartUIProvider>
      </CategoriasProvider>,
    );
    const sel = screen.getByLabelText("Cores de impressão para 100 unidades") as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.textContent)).toEqual(["Cromia"]);
    expect(sel.value).toBe(String(CROMIA));
  });

  it("adiciona ao orcamento como Cromia sem o cliente clicar em nada na impressao", async () => {
    render(
      <CategoriasProvider categorias={[]}>
        <CartUIProvider>
          <CartProvider>
            <ProdutoView produto={produtoSoCromia()} />
          </CartProvider>
        </CartUIProvider>
      </CategoriasProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it0 = lerCarrinho()[0];
    expect(it0.coresImpressao).toEqual([CROMIA]);
    expect(it0.coresImpressaoMax).toBe(0);
    expect(it0.temCromia).toBe(true);
  });
});
