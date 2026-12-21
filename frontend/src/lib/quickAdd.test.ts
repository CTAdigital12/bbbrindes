import { describe, it, expect } from "vitest";
import type { Produto, VariacaoCor } from "./types";
import {
  coresEscolhiveisNaPdp,
  itemQuickAdd,
  motivoIrParaPdp,
  rotuloIrParaPdp,
} from "./quickAdd";

// "Adicionar rapido" do catalogo: unico caminho que poe item no carrinho sem passar
// pela PDP. So pode adicionar direto quando NAO ha cor a escolher: produto com
// acessorio/tampa ou com mais de uma cor escolhivel na PDP vai para a PDP. Nos demais
// o item entra com a cor que a PDP gravaria e com a configuracao de impressao.

const cor = (nome: string, imagem?: string): VariacaoCor => ({ nome, hex: "#cbd5e1", imagem });

function produto(over: Partial<Produto> = {}): Produto {
  return {
    slug: "copo-200",
    nome: "Copo 200",
    categoria: "copos",
    descricao: "",
    material: "PP",
    aplicacoes: [],
    cores: [cor("Azul")],
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    imagens: ["https://cdn/galeria.webp"],
    codigoSite: "200",
    quantidadeMinima: 50,
    coresImpressaoMax: 4,
    temCromia: true,
    ...over,
  };
}

const bloco = (naoPreencher: boolean, cores: VariacaoCor[] = [], rotulo?: string) => ({
  rotulo,
  naoPreencher,
  cores,
});

// Linha Green Plasticaria (801 a 846): 11 cores cadastradas, a 1a SEM foto e so uma
// (no meio da lista) com foto. A PDP esconde as sem foto.
const coresUmaComFoto = [
  cor("Green Plasticaria Alaranjado"),
  cor("Green Plasticaria Azul", "https://cdn/azul.webp"),
  cor("Green Plasticaria Verde"),
];

describe("coresEscolhiveisNaPdp (espelha o seletor de cor da PDP)", () => {
  it("nenhuma cor com foto: todas sao escolhiveis (chips por nome)", () => {
    const p = produto({ cores: [cor("Azul"), cor("Verde"), cor("Preto")] });
    expect(coresEscolhiveisNaPdp(p).map((c) => c.nome)).toEqual(["Azul", "Verde", "Preto"]);
  });

  it("alguma cor com foto: so as com foto aparecem, as sem foto ficam escondidas", () => {
    const p = produto({ cores: [cor("Azul"), cor("Verde", "https://cdn/v.webp"), cor("Preto", "/img/p.webp")] });
    expect(coresEscolhiveisNaPdp(p).map((c) => c.nome)).toEqual(["Verde", "Preto"]);
    expect(coresEscolhiveisNaPdp(produto({ cores: coresUmaComFoto })).map((c) => c.nome)).toEqual([
      "Green Plasticaria Azul",
    ]);
  });

  it("produto sem cor, ou com a base 'nao preencher': nenhum seletor", () => {
    expect(coresEscolhiveisNaPdp(produto({ cores: [] }))).toEqual([]);
    const corUnica = produto({
      cores: [cor("Azul"), cor("Verde")],
      variacao: { base: bloco(true, [cor("Azul"), cor("Verde")]), acessorio: bloco(true) },
    });
    expect(coresEscolhiveisNaPdp(corUnica)).toEqual([]);
  });
});

describe("motivoIrParaPdp e rotuloIrParaPdp", () => {
  it("acessorio ligado (tampa independente ou espelho): vai para a PDP, 'Escolher cores'", () => {
    // Tampa independente (ex.: 113GC): paleta propria da tampa.
    const independente = produto({
      cores: [cor("Preto"), cor("Branco")],
      variacao: {
        base: bloco(false, [cor("Preto"), cor("Branco")], "Garrafa"),
        acessorio: bloco(false, [cor("Green Fibras Palha")], "Tampa"),
      },
    });
    expect(motivoIrParaPdp(independente)).toBe("acessorio");
    expect(rotuloIrParaPdp(independente)).toBe("Escolher cores");
    // Espelho com UMA cor so (ex.: 305GC de uma cor): continua indo pela PDP.
    const espelho = produto({
      cores: [cor("Green Fibras Palha")],
      variacao: {
        base: bloco(false, [cor("Green Fibras Palha")]),
        acessorio: bloco(false, [cor("Green Fibras Palha")]),
      },
    });
    expect(motivoIrParaPdp(espelho)).toBe("acessorio");
    expect(rotuloIrParaPdp(espelho)).toBe("Escolher cores");
  });

  it("sem acessorio e com MAIS DE UMA cor escolhivel: vai para a PDP, 'Escolher cor'", () => {
    const semFoto = produto({ cores: [cor("Azul"), cor("Verde")] });
    expect(motivoIrParaPdp(semFoto)).toBe("cor");
    expect(rotuloIrParaPdp(semFoto)).toBe("Escolher cor");
    const duasComFoto = produto({
      cores: [cor("Azul"), cor("Verde", "https://cdn/v.webp"), cor("Preto", "https://cdn/p.webp")],
    });
    expect(motivoIrParaPdp(duasComFoto)).toBe("cor");
    // Acessorio desligado nao muda a regra de cor.
    const acessorioDesligado = produto({
      cores: [cor("Azul"), cor("Verde")],
      variacao: { base: bloco(false, [cor("Azul"), cor("Verde")]), acessorio: bloco(true) },
    });
    expect(motivoIrParaPdp(acessorioDesligado)).toBe("cor");
  });

  it("no maximo UMA cor escolhivel: adiciona direto", () => {
    for (const p of [
      produto({ cores: [cor("Azul")] }),
      produto({ cores: [] }),
      // Varias cadastradas, mas so uma aparece na PDP (as outras nao tem foto).
      produto({ cores: coresUmaComFoto }),
    ]) {
      expect(motivoIrParaPdp(p)).toBeNull();
      expect(rotuloIrParaPdp(p)).toBeNull();
    }
  });
});

describe("itemQuickAdd (so para produto com no maximo uma cor escolhivel)", () => {
  it("produto de uma cor: leva a cor, a impressao do produto e nasce SEM escolha de impressao", () => {
    const it0 = itemQuickAdd(
      produto({ variacao: { base: bloco(false, [cor("Azul")], "Copo"), acessorio: bloco(true) } }),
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
      imagem: "https://cdn/galeria.webp",
      codigoSite: "200",
    });
    // O adicionar rapido nunca grava cor de acessorio.
    expect(it0.corAcessorio).toBeUndefined();
  });

  it("cor unica escolhivel que NAO e cores[0]: entra com a cor que a PDP mostra, e com a foto dela", () => {
    const it0 = itemQuickAdd(produto({ cores: coresUmaComFoto }));
    // Nunca a 1a do cadastro ("Alaranjado"), que a PDP esconde por nao ter foto.
    expect(it0.corBase).toBe("Green Plasticaria Azul");
    expect(it0.imagem).toBe("https://cdn/azul.webp");
  });

  it("produto sem cor nao inventa corBase", () => {
    const it0 = itemQuickAdd(produto({ cores: [] }));
    expect(it0.corBase).toBeUndefined();
    expect(it0.imagem).toBe("https://cdn/galeria.webp");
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
});
