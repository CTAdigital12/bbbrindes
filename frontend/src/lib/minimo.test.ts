import { describe, it, expect } from "vitest";
import { formatarMinimo, menorMinimoDoSite, minimoValido } from "./minimo";
import { produtos as produtosMock } from "@/data/produtos";

// Menor pedido minimo do site, usado nas frases gerais (faixa do topo e subtitulo
// do catalogo). O numero vem do cadastro; o codigo nao guarda numero nenhum.

describe("menorMinimoDoSite", () => {
  it("lista vazia, nula ou indefinida devolve null", () => {
    expect(menorMinimoDoSite([])).toBeNull();
    expect(menorMinimoDoSite(null)).toBeNull();
    expect(menorMinimoDoSite(undefined)).toBeNull();
  });

  it("todos com 100 devolve 100", () => {
    expect(
      menorMinimoDoSite([{ quantidadeMinima: 100 }, { quantidadeMinima: 100 }, { quantidadeMinima: 100 }]),
    ).toBe(100);
  });

  it("mistura devolve o menor", () => {
    expect(
      menorMinimoDoSite([{ quantidadeMinima: 100 }, { quantidadeMinima: 50 }, { quantidadeMinima: 500 }]),
    ).toBe(50);
    expect(menorMinimoDoSite([{ quantidadeMinima: 500 }, { quantidadeMinima: 100 }])).toBe(100);
  });

  it("ignora valor ausente, zero, negativo, quebrado e nao numerico", () => {
    const invalidos = [
      {},
      { quantidadeMinima: undefined },
      { quantidadeMinima: null },
      { quantidadeMinima: 0 },
      { quantidadeMinima: -50 },
      { quantidadeMinima: 12.5 },
      { quantidadeMinima: Number.NaN },
      { quantidadeMinima: Number.POSITIVE_INFINITY },
      { quantidadeMinima: "50" },
    ];
    expect(menorMinimoDoSite(invalidos)).toBeNull();
    expect(menorMinimoDoSite([...invalidos, { quantidadeMinima: 100 }])).toBe(100);
  });

  it("produto fora do site (canais.site === false) nao conta", () => {
    expect(
      menorMinimoDoSite([
        { quantidadeMinima: 10, canais: { site: false } },
        { quantidadeMinima: 100, canais: { site: true } },
      ]),
    ).toBe(100);
    expect(menorMinimoDoSite([{ quantidadeMinima: 10, canais: { site: false } }])).toBeNull();
  });

  it("produto antigo sem a flag de canal (ausente ou nula) conta como publicado", () => {
    expect(
      menorMinimoDoSite([
        { quantidadeMinima: 50 },
        { quantidadeMinima: 100, canais: { site: null } },
        { quantidadeMinima: 200, canais: null },
      ]),
    ).toBe(50);
  });

  it("os dados de exemplo (usados quando o admin nao responde) nao geram numero", () => {
    // Se um dia alguem puser quantidadeMinima nos dados de exemplo, as frases do
    // site passariam a mostrar um numero que nao veio do cadastro. Este teste trava
    // essa decisao: sem cadastro, a frase sai sem numero.
    expect(menorMinimoDoSite(produtosMock)).toBeNull();
  });
});

describe("minimoValido", () => {
  it("so aceita numero inteiro maior que zero", () => {
    expect(minimoValido(1)).toBe(true);
    expect(minimoValido(50)).toBe(true);
    expect(minimoValido(0)).toBe(false);
    expect(minimoValido(-1)).toBe(false);
    expect(minimoValido(1.5)).toBe(false);
    expect(minimoValido(Number.NaN)).toBe(false);
    expect(minimoValido("50")).toBe(false);
    expect(minimoValido(null)).toBe(false);
    expect(minimoValido(undefined)).toBe(false);
  });
});

describe("formatarMinimo", () => {
  it("formata como os outros numeros do site (pt-BR)", () => {
    expect(formatarMinimo(50)).toBe("50");
    expect(formatarMinimo(100)).toBe("100");
    expect(formatarMinimo(1000)).toBe("1.000");
  });

  it("sem minimo valido devolve null (a frase sai sem numero)", () => {
    expect(formatarMinimo(null)).toBeNull();
    expect(formatarMinimo(undefined)).toBeNull();
    expect(formatarMinimo(0)).toBeNull();
    expect(formatarMinimo(-10)).toBeNull();
    expect(formatarMinimo(Number.NaN)).toBeNull();
  });
});
