import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { CartProvider, type ItemOrcamento } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import { CategoriasProvider } from "@/lib/categorias-context";
import type { Produto } from "@/lib/types";
import CatalogoClient from "./CatalogoClient";

// "Adicionar rapido" do catalogo nos DOIS pontos (botao do card e botao do
// quickview). Rede de seguranca do pedido: so adiciona direto quando NAO ha cor a
// escolher. Produto com acessorio/tampa (iria sem a cor da tampa e derrubaria o
// pedido no CRM) vira "Escolher cores"; produto com mais de uma cor escolhivel na PDP
// (entrava com a 1a cor do cadastro sem o cliente escolher) vira "Escolher cor". Os
// dois levam para a PDP. Nos demais o item leva a cor que a PDP mostra e a
// configuracao de impressao do produto, pra /orcamento exigir a escolha.

// next/link vira um <a> simples (sem o contexto de router do Next no teste).
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));
// O catalogo le os filtros da querystring: aqui, sem filtro nenhum.
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

const STORAGE_KEY = "bbbrindes:orcamento";

const cor = (nome: string, codigo: string, imagem?: string) => ({
  nome,
  codigo,
  hex: "#cbd5e1",
  imagem,
});

function produtoBase(over: Partial<Produto>): Produto {
  return {
    slug: "x",
    nome: "X",
    categoria: "copos",
    descricao: "Descricao",
    material: "PP",
    aplicacoes: [],
    cores: [cor("Azul", "11"), cor("Verde", "12")],
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    imagens: [],
    quantidadeMinima: 100,
    ...over,
  };
}

// Simples de UMA cor, com impressao configuravel (numero de cores): adiciona direto.
const simples = produtoBase({
  slug: "copo-200",
  nome: "Copo Simples 200",
  codigoSite: "200",
  cores: [cor("Azul", "11")],
  coresImpressaoMax: 4,
  temCromia: false,
  variacao: {
    base: { rotulo: "Copo", naoPreencher: false, cores: [cor("Azul", "11")] },
    acessorio: { naoPreencher: true, cores: [] },
  },
});
// Simples com VARIAS cores escolhiveis na PDP (sem acessorio): vai para a PDP.
const variasCores = produtoBase({
  slug: "caneca-406",
  nome: "Caneca Varias Cores 406",
  cores: [cor("Azul", "11"), cor("Verde", "12"), cor("Preto", "02")],
  coresImpressaoMax: 4,
});
// Linha Green Plasticaria (ex.: 846): varias cores cadastradas, a 1a SEM foto e so
// uma com foto. A PDP so mostra a com foto, entao adiciona direto, com ESSA cor.
const umaCorComFoto = produtoBase({
  slug: "regua-846",
  nome: "Regua Uma Foto 846",
  cores: [
    cor("Green Plasticaria Alaranjado", "30"),
    cor("Green Plasticaria Azul", "31", "https://cdn/azul.webp"),
    cor("Green Plasticaria Verde", "32"),
  ],
  coresImpressaoMax: 1,
  imagens: ["https://cdn/galeria.webp"],
});
// Tampa independente (ex.: 113GC): garrafa em cores padrao + tampa em Green Fibras.
const tampaIndependente = produtoBase({
  slug: "squeeze-113gc",
  nome: "Squeeze Tampa 113GC",
  cores: [cor("Preto", "02"), cor("Branco", "03")],
  coresImpressaoMax: 6,
  variacao: {
    base: { rotulo: "Garrafa", naoPreencher: false, cores: [cor("Preto", "02"), cor("Branco", "03")] },
    acessorio: {
      rotulo: "Tampa",
      naoPreencher: false,
      cores: [cor("Green Fibras Palha", "52"), cor("Green Fibras Lilás", "53")],
    },
  },
});
// Espelho (ex.: 305GC): mesma paleta na base e no acessorio.
const espelho = produtoBase({
  slug: "xicara-305gc",
  nome: "Xicara Espelho 305GC",
  cores: [cor("Green Fibras Palha", "52")],
  coresImpressaoMax: 2,
  variacao: {
    base: { naoPreencher: false, cores: [cor("Green Fibras Palha", "52")] },
    acessorio: { naoPreencher: false, cores: [cor("Green Fibras Palha", "52")] },
  },
});
// So Cromia (ex.: 1148): sem numero de cores, com Cromia.
const soCromia = produtoBase({
  slug: "chaveiro-1148",
  nome: "Chaveiro Cromia 1148",
  cores: [cor("cromia digital", "01")],
  coresImpressaoMax: 0,
  temCromia: true,
});

function renderCatalogo() {
  return render(
    <CategoriasProvider categorias={[]}>
      <CartUIProvider>
        <CartProvider>
          <CatalogoClient
            produtos={[simples, variasCores, umaCorComFoto, tampaIndependente, espelho, soCromia]}
          />
        </CartProvider>
      </CartUIProvider>
    </CategoriasProvider>,
  );
}

function lerCarrinho() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as ItemOrcamento[]) : [];
}

// Card (<article>) do produto pelo nome.
function card(nome: string): HTMLElement {
  const el = screen.getByRole("link", { name: nome }).closest("article");
  if (!el) throw new Error(`card nao encontrado: ${nome}`);
  return el as HTMLElement;
}

beforeEach(() => {
  window.localStorage.clear();
  // jsdom nao tem matchMedia (o catalogo usa pra saber se e mobile).
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("adicionar rapido no CARD do catalogo", () => {
  it("produto com tampa (independente ou espelho): o botao vira link 'Escolher cores' para a PDP", () => {
    renderCatalogo();
    for (const p of [tampaIndependente, espelho]) {
      const c = within(card(p.nome));
      const link = c.getByRole("link", { name: "Escolher cores" });
      expect(link.getAttribute("href")).toBe(`/produto/${p.slug}`);
      // Nao existe botao de adicionar direto nesses cards.
      expect(c.queryByRole("button", { name: /Adicionar/ })).toBeNull();
    }
    // Nada foi para o carrinho.
    expect(lerCarrinho()).toHaveLength(0);
  });

  it("produto com MAIS DE UMA cor escolhivel: o botao vira link 'Escolher cor' para a PDP", () => {
    renderCatalogo();
    const c = within(card(variasCores.nome));
    const link = c.getByRole("link", { name: "Escolher cor" });
    expect(link.getAttribute("href")).toBe("/produto/caneca-406");
    expect(c.queryByRole("button", { name: /Adicionar/ })).toBeNull();
    expect(lerCarrinho()).toHaveLength(0);
  });

  it("varias cores cadastradas mas so UMA com foto: adiciona direto com a cor que a PDP mostra", async () => {
    renderCatalogo();
    const c = within(card(umaCorComFoto.nome));
    expect(c.queryByRole("link", { name: /Escolher cor/ })).toBeNull();
    fireEvent.click(c.getByRole("button", { name: /Adicionar ao orçamento/ }));
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it0 = lerCarrinho()[0];
    // Nao e a 1a do cadastro ("Alaranjado", sem foto e escondida na PDP).
    expect(it0.corBase).toBe("Green Plasticaria Azul");
    expect(it0.imagem).toBe("https://cdn/azul.webp");
    expect(it0.coresImpressaoMax).toBe(1);
    expect(it0.coresImpressao).toEqual([null]);
  });

  it("produto de uma cor: adiciona direto, com a configuracao de impressao e sem escolha feita", async () => {
    renderCatalogo();
    fireEvent.click(within(card(simples.nome)).getByRole("button", { name: /Adicionar ao orçamento/ }));
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it0 = lerCarrinho()[0];
    expect(it0.produtoSlug).toBe("copo-200");
    expect(it0.corBase).toBe("Azul");
    expect(it0.corAcessorio).toBeUndefined();
    expect(it0.qtds).toEqual([100]);
    expect(it0.quantidadeMinima).toBe(100);
    // O que faltava: a /orcamento precisa saber que o produto tem impressao.
    expect(it0.coresImpressaoMax).toBe(4);
    expect(it0.temCromia).toBe(false);
    expect(it0.coresImpressao).toEqual([null]);
  });

  it("produto so Cromia: adiciona direto ja como Cromia", async () => {
    renderCatalogo();
    fireEvent.click(within(card(soCromia.nome)).getByRole("button", { name: /Adicionar ao orçamento/ }));
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it0 = lerCarrinho()[0];
    expect(it0.coresImpressaoMax).toBe(0);
    expect(it0.temCromia).toBe(true);
    expect(it0.coresImpressao).toEqual([-1]);
  });
});

describe("adicionar rapido no QUICKVIEW do catalogo", () => {
  function abrirQuickview(nome: string) {
    fireEvent.click(within(card(nome)).getByRole("button", { name: "Ver rápido" }));
    return within(screen.getByRole("dialog"));
  }

  it("produto com tampa: o botao vira link 'Escolher cores' para a PDP", () => {
    renderCatalogo();
    const qv = abrirQuickview(tampaIndependente.nome);
    const link = qv.getByRole("link", { name: "Escolher cores" });
    expect(link.getAttribute("href")).toBe("/produto/squeeze-113gc");
    expect(qv.queryByRole("button", { name: /Adicionar ao orçamento/ })).toBeNull();
    expect(lerCarrinho()).toHaveLength(0);
  });

  it("produto com mais de uma cor escolhivel: o botao vira link 'Escolher cor' para a PDP", () => {
    renderCatalogo();
    const qv = abrirQuickview(variasCores.nome);
    const link = qv.getByRole("link", { name: "Escolher cor" });
    expect(link.getAttribute("href")).toBe("/produto/caneca-406");
    expect(qv.queryByRole("button", { name: /Adicionar ao orçamento/ })).toBeNull();
    expect(lerCarrinho()).toHaveLength(0);
  });

  it("uma cor escolhivel que nao e a 1a do cadastro: adiciona direto com ela", async () => {
    renderCatalogo();
    const qv = abrirQuickview(umaCorComFoto.nome);
    fireEvent.click(qv.getByRole("button", { name: /Adicionar ao orçamento/ }));
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    expect(lerCarrinho()[0].corBase).toBe("Green Plasticaria Azul");
  });

  it("produto de uma cor: adiciona direto com a configuracao de impressao", async () => {
    renderCatalogo();
    const qv = abrirQuickview(simples.nome);
    fireEvent.click(qv.getByRole("button", { name: /Adicionar ao orçamento/ }));
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it0 = lerCarrinho()[0];
    expect(it0.produtoSlug).toBe("copo-200");
    expect(it0.coresImpressaoMax).toBe(4);
    expect(it0.coresImpressao).toEqual([null]);
    expect(it0.corAcessorio).toBeUndefined();
  });
});
