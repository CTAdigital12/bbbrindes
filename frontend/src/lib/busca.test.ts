import { describe, it, expect } from "vitest";
import type { Produto } from "./types";
import { codigoCasaBusca, compactarCodigo, normalizarTexto, produtoCasaBusca } from "./busca";

// Busca do catalogo: por texto (regra de sempre) OU pelo codigo do produto no site.

function produto(over: Partial<Produto> = {}): Produto {
  return {
    slug: "squeeze-113gc",
    nome: "Squeeze 550 mL Ecológico",
    categoria: "squeezes",
    descricao: "Garrafa com tampa rosqueável",
    material: "PEAD",
    aplicacoes: [],
    cores: [],
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    codigoSite: "113GC",
    ...over,
  };
}

const nomeCategoria = (slug: string) => (slug === "squeezes" ? "Squeezes e Garrafas" : slug);

describe("normalizarTexto e compactarCodigo", () => {
  it("tira acento e caixa", () => {
    expect(normalizarTexto("Ecológico ÁGUA")).toBe("ecologico agua");
  });

  it("compacta o codigo: sem espaco, hifen, sublinhado, ponto ou barra", () => {
    expect(compactarCodigo("332GC CL")).toBe("332gccl");
    expect(compactarCodigo(" 113 - gc ")).toBe("113gc");
    expect(compactarCodigo("113_G.C/1")).toBe("113gc1");
  });
});

describe("codigoCasaBusca", () => {
  it("casa o codigo inteiro em qualquer forma de digitar", () => {
    for (const t of ["113GC", "113gc", "113 gc", "113-GC", " 113GC "]) {
      expect(codigoCasaBusca("113GC", t)).toBe(true);
    }
    for (const t of ["233 PB", "233pb", "233 pb", "233-PB"]) {
      expect(codigoCasaBusca("233 PB", t)).toBe(true);
    }
    for (const t of ["332GC CL", "332gccl", "332gc cl", "332 GC CL"]) {
      expect(codigoCasaBusca("332GC CL", t)).toBe(true);
    }
    // Codigo cadastrado em minusculo (ex.: 407gc).
    expect(codigoCasaBusca("407gc", "407GC")).toBe(true);
  });

  it("so o numero traz a familia (113, 113G, 113GC), nunca outro numero que comeca igual", () => {
    expect(codigoCasaBusca("113", "113")).toBe(true);
    expect(codigoCasaBusca("113G", "113")).toBe(true);
    expect(codigoCasaBusca("113GC", "113")).toBe(true);
    expect(codigoCasaBusca("1132", "113")).toBe(false);
    expect(codigoCasaBusca("1138", "113")).toBe(false);
    expect(codigoCasaBusca("113", "11")).toBe(false);
  });

  it("numero + parte do sufixo filtra dentro da familia", () => {
    expect(codigoCasaBusca("113G", "113g")).toBe(true);
    expect(codigoCasaBusca("113GC", "113g")).toBe(true);
    expect(codigoCasaBusca("113", "113g")).toBe(false);
    expect(codigoCasaBusca("332 PB", "332 pb")).toBe(true);
    expect(codigoCasaBusca("332G PB", "332 pb")).toBe(true);
    expect(codigoCasaBusca("332GC CL", "332 pb")).toBe(false);
  });

  it("termo que nao comeca com numero nunca casa por codigo", () => {
    for (const t of ["gc", "g", "pb", "cl", "squeeze", "caneca 113", ""]) {
      expect(codigoCasaBusca("113GC", t)).toBe(false);
      expect(codigoCasaBusca("233 PB", t)).toBe(false);
    }
  });

  it("produto sem codigo nao casa", () => {
    expect(codigoCasaBusca(undefined, "113")).toBe(false);
    expect(codigoCasaBusca("", "113")).toBe(false);
  });
});

describe("produtoCasaBusca", () => {
  it("termo vazio casa com tudo", () => {
    expect(produtoCasaBusca(produto(), "", nomeCategoria)).toBe(true);
  });

  it("por texto: nome, categoria, descricao e material, sem acento e sem caixa", () => {
    const p = produto();
    expect(produtoCasaBusca(p, "squeeze", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "ECOLOGICO", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "garrafas", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "rosqueavel", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "pead", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "caneca", nomeCategoria)).toBe(false);
  });

  it("pelo codigo do site, mesmo quando o texto nao tem o codigo", () => {
    const p = produto();
    expect(produtoCasaBusca(p, "113GC", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "113 gc", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "113", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "114", nomeCategoria)).toBe(false);
  });

  it("numero que aparece no nome continua casando pelo texto", () => {
    expect(produtoCasaBusca(produto(), "550", nomeCategoria)).toBe(true);
  });

  it("produto sem codigo segue achado so pelo texto", () => {
    const p = produto({ codigoSite: undefined });
    expect(produtoCasaBusca(p, "squeeze", nomeCategoria)).toBe(true);
    expect(produtoCasaBusca(p, "113GC", nomeCategoria)).toBe(false);
  });
});
