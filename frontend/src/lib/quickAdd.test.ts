import { describe, it, expect } from "vitest";
import type { Produto } from "./types";
import { itemQuickAdd, precisaEscolherCoresNaPdp } from "./quickAdd";

// "Adicionar rapido" do catalogo: unico caminho que poe item no carrinho sem passar
// pela PDP. Produto com acessorio/tampa NAO pode ser adicionado direto (iria sem a
// cor da tampa), e os demais precisam levar a configuracao de impressao no item.

function produto(over: Partial<Produto> = {}): Produto {
  return {
    slug: "copo-200",
    nome: "Copo 200",
    categoria: "copos",
    descricao: "",
    material: "PP",
    aplicacoes: [],
    cores: [
      { nome: "Azul", codigo: "11", hex: "#1f4aa8" },
      { nome: "Verde", codigo: "12", hex: "#3e9b40" },
    ],
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    imagens: ["https://cdn/copo.webp"],
    codigoSite: "200",
    quantidadeMinima: 50,
    coresImpressaoMax: 4,
    temCromia: true,
    ...over,
  };
}

const bloco = (naoPreencher: boolean, nomes: string[] = [], rotulo?: string) => ({
  rotulo,
  naoPreencher,
  cores: nomes.map((nome) => ({ nome, hex: "#000000" })),
});

describe("precisaEscolherCoresNaPdp", () => {
  it("produto simples (sem variacao ou com acessorio desligado) adiciona direto", () => {
    expect(precisaEscolherCoresNaPdp(produto())).toBe(false);
    expect(
      precisaEscolherCoresNaPdp(
        produto({ variacao: { base: bloco(false, ["Azul"]), acessorio: bloco(true) } }),
      ),
    ).toBe(false);
  });

  it("produto com acessorio ligado (tampa independente ou espelho) vai para a PDP", () => {
    // Tampa independente (ex.: 113GC): paleta propria da tampa.
    expect(
      precisaEscolherCoresNaPdp(
        produto({
          variacao: {
            base: bloco(false, ["Preto"], "Garrafa"),
            acessorio: bloco(false, ["Green Fibras Palha"], "Tampa"),
          },
        }),
      ),
    ).toBe(true);
    // Espelho (ex.: 305GC): mesma paleta nos dois blocos.
    expect(
      precisaEscolherCoresNaPdp(
        produto({
          variacao: {
            base: bloco(false, ["Green Fibras Palha"]),
            acessorio: bloco(false, ["Green Fibras Palha"]),
          },
        }),
      ),
    ).toBe(true);
  });
});

describe("itemQuickAdd", () => {
  it("leva a configuracao de impressao do produto e nasce SEM escolha de impressao", () => {
    const it0 = itemQuickAdd(
      produto({ variacao: { base: bloco(false, ["Azul", "Verde"], "Copo"), acessorio: bloco(true) } }),
    );
    expect(it0).toEqual({
      produtoSlug: "copo-200",
      nome: "Copo 200",
      corBase: "Azul",
      rotuloBase: "Copo",
      qtds: [50],
      quantidadeMinima: 50,
      // null = a /orcamento exige a escolha antes de enviar.
      coresImpressao: [null],
      coresImpressaoMax: 4,
      temCromia: true,
      imagem: "https://cdn/copo.webp",
      codigoSite: "200",
    });
    // O adicionar rapido nunca grava cor de acessorio.
    expect(it0.corAcessorio).toBeUndefined();
  });

  it("produto sem impressao configuravel vai como 'sem impressao' (0), igual a PDP", () => {
    const it0 = itemQuickAdd(produto({ coresImpressaoMax: undefined, temCromia: false }));
    expect(it0.coresImpressaoMax).toBe(0);
    expect(it0.temCromia).toBe(false);
    expect(it0.coresImpressao).toEqual([0]);
  });

  it("usa o minimo padrao (100) quando o produto nao traz quantidadeMinima", () => {
    const it0 = itemQuickAdd(produto({ quantidadeMinima: undefined }));
    expect(it0.qtds).toEqual([100]);
    expect(it0.quantidadeMinima).toBe(100);
  });

  it("produto sem cores nao inventa corBase", () => {
    expect(itemQuickAdd(produto({ cores: [] })).corBase).toBeUndefined();
  });
});
