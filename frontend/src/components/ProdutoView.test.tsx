import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { CartProvider } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import { CategoriasProvider } from "@/lib/categorias-context";
import type { Produto } from "@/lib/types";
import ProdutoView from "./ProdutoView";

// PDP: tampa INDEPENDENTE (paletas disjuntas) + bolinha com a cor oficial (FIX 1/2).
// next/link vira um <a> simples (sem o contexto de router do Next no teste).
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

const STORAGE_KEY = "bbbrindes:orcamento";

function renderPdp(produto: Produto) {
  return render(
    <CategoriasProvider categorias={[]}>
      <CartUIProvider>
        <CartProvider>
          <ProdutoView produto={produto} />
        </CartProvider>
      </CartUIProvider>
    </CategoriasProvider>,
  );
}

function lerCarrinho() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
}

const base = (nome: string, codigo: string): Produto["cores"][number] => ({
  nome,
  codigo,
  // Cinza que o mapper injeta quando o hex do dado vem vazio (produtos "Colors"):
  // e o que hoje deixa a bolinha "gelo". FIX 2 deve pintar pela paleta oficial.
  hex: "#cbd5e1",
});

// Produto de TAMPA INDEPENDENTE (ex.: Squeeze 113GC): corpo em paleta padrao
// (02..18, sem foto, hex cinza do mapper) + tampa em Green Fibras (52/53, com foto
// e hex proprio). Codigos de base e acessorio sao DISJUNTOS.
function produtoTampaIndependente(): Produto {
  return {
    slug: "squeeze-113gc",
    nome: "Squeeze 113GC",
    categoria: "squeezes",
    descricao: "Squeeze composto",
    material: "PEAD",
    aplicacoes: [],
    cores: [base("Preto", "02"), base("Branco", "03"), base("Amarelo", "04")],
    variacao: {
      base: {
        rotulo: "Garrafa",
        naoPreencher: false,
        cores: [base("Preto", "02"), base("Branco", "03"), base("Amarelo", "04")],
      },
      acessorio: {
        rotulo: "Tampa",
        naoPreencher: false,
        cores: [
          { nome: "Green Fibras Palha", codigo: "52", hex: "#d9c28b", imagem: "https://cdn/palha.webp" },
          { nome: "Green Fibras Lilás", codigo: "53", hex: "#a98fb0", imagem: "https://cdn/lilas.webp" },
        ],
      },
      combinacoes: [],
    },
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: [],
  };
}

// Produto ESPELHO (ex.: 142G/305GC em prod): corpo e tampa na MESMA paleta Green
// Fibras (50/51). Codigos se sobrepoem => tampa espelha a garrafa (sem mudanca).
function produtoEspelho(): Produto {
  const cores = [
    { nome: "Green Fibras Madeira", codigo: "50", hex: "#b48a5a", imagem: "https://cdn/madeira.webp" },
    { nome: "Green Fibras Coco", codigo: "51", hex: "#7a5235", imagem: "https://cdn/coco.webp" },
  ];
  return {
    slug: "copo-142g",
    nome: "Copo 142G",
    categoria: "copos",
    descricao: "Copo composto espelho",
    material: "Green Fibras",
    aplicacoes: [],
    cores,
    variacao: {
      base: { rotulo: "Copo", naoPreencher: false, cores },
      acessorio: { rotulo: "Tampa", naoPreencher: false, cores: cores.map((c) => ({ ...c })) },
      combinacoes: [],
    },
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: [],
  };
}

beforeEach(() => {
  window.localStorage.clear();
});
// vitest.config nao liga globals, entao o auto-cleanup do testing-library nao roda:
// desmonta a arvore entre os testes (senao varias PDPs ficam montadas e as queries
// acham botoes duplicados / o localStorage recebe o item da PDP errada).
afterEach(() => cleanup());

describe("PDP tampa independente (paletas disjuntas)", () => {
  it("renderiza DOIS seletores independentes: garrafa (chips por nome) + tampa (bolinhas)", () => {
    renderPdp(produtoTampaIndependente());
    // Seletor da garrafa: chips por nome (base sem foto), um por cor padrao.
    expect(screen.getByRole("button", { name: "Preto" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Branco" })).toBeTruthy();
    // Seletor da tampa: bolinhas das PROPRIAS cores de tampa (Green Fibras), nao o
    // espelho da garrafa.
    expect(screen.getByRole("button", { name: "Green Fibras Palha" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Lilás" })).toBeTruthy();
    // Comeca na 1a garrafa e na 1a tampa (cada uma da sua paleta), distintas.
    expect(screen.getByRole("button", { name: "Preto", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: true })).toBeTruthy();
  });

  it("FIX 2: a bolinha/ponto da garrafa usa a cor OFICIAL da paleta, nao o cinza do mapper", () => {
    renderPdp(produtoTampaIndependente());
    const pretoBtn = screen.getByRole("button", { name: "Preto" });
    const dot = pretoBtn.querySelector("span[aria-hidden='true']");
    const estilo = dot?.getAttribute("style") ?? "";
    // Preto (codigo 02) = #1f1f1f (aceita hex ou rgb na serializacao do jsdom).
    expect(estilo).toMatch(/#1f1f1f|rgb\(\s*31\s*,\s*31\s*,\s*31\s*\)/i);
    // E NUNCA o cinza placeholder (#cbd5e1 / rgb(203,213,225)).
    expect(estilo).not.toMatch(/#cbd5e1|rgb\(\s*203\s*,\s*213\s*,\s*225\s*\)/i);
  });

  it("clicar na FOTO da tampa na galeria seleciona essa cor de tampa, sem mexer na garrafa", () => {
    renderPdp(produtoTampaIndependente());
    // A 2a miniatura e a foto da 2a cor de tampa (Lilás); a 1a cor (Palha) ja vem
    // selecionada. Clicar na foto deve passar a tampa para Lilás.
    fireEvent.click(screen.getByRole("button", { name: "Imagem 2" }));
    expect(screen.getByRole("button", { name: "Green Fibras Lilás", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: false })).toBeTruthy();
    // A garrafa NAO muda ao escolher a tampa pela foto.
    expect(screen.getByRole("button", { name: "Preto", pressed: true })).toBeTruthy();
  });

  it("garrafa e tampa sao independentes: trocar a garrafa nao mexe na tampa", () => {
    renderPdp(produtoTampaIndependente());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    expect(screen.getByRole("button", { name: "Branco", pressed: true })).toBeTruthy();
    // Tampa continua na cor escolhida (Palha), nao espelha a garrafa.
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: true })).toBeTruthy();
  });

  it("adiciona ao orcamento com corBase (garrafa) e corAcessorio (tampa) preenchidos e DISTINTOS", async () => {
    renderPdp(produtoTampaIndependente());
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it.corBase).toBe("Preto");
    expect(it.corAcessorio).toBe("Green Fibras Palha");
    expect(it.corBase).not.toBe(it.corAcessorio);
    expect(it.rotuloBase).toBe("Garrafa");
    expect(it.rotuloAcessorio).toBe("Tampa");
  });
});

describe("PDP produto ESPELHO (paletas iguais) nao regride", () => {
  it("mantem UM seletor de tampa espelho e a tampa acompanha a garrafa", () => {
    renderPdp(produtoEspelho());
    // Com paleta igual, a garrafa (bolinha, nome exato) comeca em Madeira...
    expect(screen.getByRole("button", { name: "Green Fibras Madeira", pressed: true })).toBeTruthy();
    // ...e a tampa ESPELHA: unica opcao, marcada com "(igual a ...)" e ja selecionada.
    const tampaInicial = screen.getByRole("button", { name: /\(igual/ });
    expect(tampaInicial.getAttribute("aria-pressed")).toBe("true");
    expect(tampaInicial.getAttribute("aria-label")).toMatch(/Green Fibras Madeira/);
    // Trocar a garrafa para Coco leva a tampa junto (espelho recalcula para Coco).
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Coco" }));
    expect(screen.getByRole("button", { name: "Green Fibras Coco", pressed: true })).toBeTruthy();
    const tampaApos = screen.getByRole("button", { name: /\(igual/ });
    expect(tampaApos.getAttribute("aria-pressed")).toBe("true");
    expect(tampaApos.getAttribute("aria-label")).toMatch(/Green Fibras Coco/);
  });

  it("no espelho o item leva corBase == corAcessorio (tampa acompanha a garrafa)", async () => {
    renderPdp(produtoEspelho());
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it.corBase).toBe("Green Fibras Madeira");
    expect(it.corAcessorio).toBe("Green Fibras Madeira");
  });
});
