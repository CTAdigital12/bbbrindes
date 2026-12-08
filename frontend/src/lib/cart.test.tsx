import type { ReactNode } from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  CartProvider,
  useCart,
  coresDoItem,
  coresImprEfetiva,
  rotuloCoresImpr,
  somaQtds,
  normalizarItem,
  type ItemOrcamento,
} from "./cart";

// Carrinho de orcamento e funcionalidade critica (CLAUDE.md regra 19). Estes
// testes exercitam o hook real dentro do CartProvider, incluindo a persistencia
// em localStorage e a MIGRACAO do shape antigo (cor unica + 1 quantidade) para o
// novo (cores base x acessorio + ate 3 quantidades).

const STORAGE_KEY = "bbbrindes:orcamento";

function wrapper({ children }: { children: ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}

function item(over: Partial<ItemOrcamento> = {}): ItemOrcamento {
  return { produtoSlug: "squeeze-300ml", nome: "Squeeze 300ml", corBase: "Azul", qtds: [500], ...over };
}

function montar() {
  return renderHook(() => useCart(), { wrapper });
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("carrinho de orcamento", () => {
  it("comeca vazio", () => {
    const { result } = montar();
    expect(result.current.itens).toHaveLength(0);
    expect(result.current.totalItens).toBe(0);
  });

  it("adiciona um item novo", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item()));
    expect(result.current.itens).toHaveLength(1);
    expect(result.current.totalItens).toBe(500);
  });

  it("substitui as quantidades quando o mesmo produto e cores entram de novo", () => {
    // Faixas de quantidade nao somam: a ultima configuracao vence.
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [500] })));
    act(() => result.current.adicionar(item({ qtds: [1000, 3000] })));
    expect(result.current.itens).toHaveLength(1);
    expect(result.current.itens[0].qtds).toEqual([1000, 3000]);
    expect(result.current.totalItens).toBe(4000);
  });

  it("mantem itens separados quando a cor base difere", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ corBase: "Azul" })));
    act(() => result.current.adicionar(item({ corBase: "Verde" })));
    expect(result.current.itens).toHaveLength(2);
    expect(result.current.totalItens).toBe(1000);
  });

  it("mantem itens separados quando so a cor acessorio difere", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ corBase: "Preto", corAcessorio: "Creme" })));
    act(() => result.current.adicionar(item({ corBase: "Preto", corAcessorio: "Verde" })));
    expect(result.current.itens).toHaveLength(2);
  });

  it("altera uma faixa de quantidade por slot e nunca fica negativa", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [500] })));
    act(() => result.current.alterarQuantidade(0, 0, 700));
    expect(result.current.itens[0].qtds[0]).toBe(700);
    // Preenche a 2a faixa (slot 1).
    act(() => result.current.alterarQuantidade(0, 1, 1000));
    expect(result.current.itens[0].qtds).toEqual([700, 1000]);
    // Valor negativo e preso em 0 (faixa vazia); a UI cuida do minimo.
    act(() => result.current.alterarQuantidade(0, 0, -5));
    expect(result.current.itens[0].qtds[0]).toBe(0);
  });

  it("remove um item pelo indice", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ corBase: "Azul" })));
    act(() => result.current.adicionar(item({ corBase: "Verde" })));
    act(() => result.current.remover(0));
    expect(result.current.itens).toHaveLength(1);
    expect(result.current.itens[0].corBase).toBe("Verde");
  });

  it("limpa o carrinho", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item()));
    act(() => result.current.limpar());
    expect(result.current.itens).toHaveLength(0);
    expect(result.current.totalItens).toBe(0);
  });

  it("persiste no localStorage e recarrega numa nova montagem", () => {
    const primeira = montar();
    act(() => primeira.result.current.adicionar(item({ qtds: [4000] })));
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("squeeze-300ml");
    primeira.unmount();

    const segunda = montar();
    expect(segunda.result.current.itens).toHaveLength(1);
    expect(segunda.result.current.totalItens).toBe(4000);
  });

  it("migra itens no formato antigo salvos no localStorage", () => {
    // Orcamento salvo antes da reuniao Joy: cor unica string + 1 quantidade.
    const antigo = [
      { produtoSlug: "squeeze-300ml", nome: "Squeeze 300ml", cor: "Azul", quantidade: 1000 },
    ];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(antigo));
    const { result } = montar();
    expect(result.current.itens).toHaveLength(1);
    const it = result.current.itens[0];
    expect(it.corBase).toBe("Azul");
    expect(it.corAcessorio).toBeUndefined();
    expect(it.qtds).toEqual([1000]);
    expect(result.current.totalItens).toBe(1000);
  });

  it("ignora dados corrompidos no localStorage sem quebrar", () => {
    window.localStorage.setItem(STORAGE_KEY, "{isto-nao-e-json");
    const { result } = montar();
    expect(result.current.itens).toHaveLength(0);
  });
});

describe("helpers de exibicao do item", () => {
  it("somaQtds soma apenas as faixas positivas", () => {
    expect(somaQtds([500, 0, 1000])).toBe(1500);
    expect(somaQtds([])).toBe(0);
  });

  it("coresDoItem formata rotulo + cor em minusculo juntados por ponto", () => {
    expect(
      coresDoItem(
        item({ corBase: "Preto", corAcessorio: "Creme", rotuloBase: "Garrafa", rotuloAcessorio: "Tampa" }),
      ),
    ).toBe("Garrafa preto · Tampa creme");
    // Sem rotulo, cai em "Cor"; sem cor acessorio, so a base.
    expect(coresDoItem(item({ corBase: "Azul", corAcessorio: undefined, rotuloBase: undefined }))).toBe(
      "Cor azul",
    );
    // Sem nenhuma cor, string vazia.
    expect(coresDoItem(item({ corBase: undefined, corAcessorio: undefined }))).toBe("");
  });

  it("normalizarItem deriva qtds do campo legado quantidade", () => {
    const n = normalizarItem({ produtoSlug: "p", nome: "P", cor: "Azul", quantidade: 500 });
    expect(n.corBase).toBe("Azul");
    expect(n.qtds).toEqual([500]);
  });
});

describe("cores de impressao por faixa", () => {
  it("normalizarItem alinha coresImpressao a qtds e respeita o max", () => {
    const n = normalizarItem({
      produtoSlug: "p",
      nome: "P",
      qtds: [500, 0, 1000],
      // slot 2 (1000) tem escolha 2; slot 0 vem invalido (acima do max) -> null.
      coresImpressao: [9, null, 2],
      coresImpressaoMax: 3,
    });
    // qtds compacta os zeros; coresImpressao segue o MESMO filtro por indice.
    expect(n.qtds).toEqual([500, 1000]);
    expect(n.coresImpressao).toEqual([null, 2]);
    expect(n.coresImpressaoMax).toBe(3);
  });

  it("item legado (sem o campo) vira max 0 e escolhas nulas", () => {
    const n = normalizarItem({ produtoSlug: "p", nome: "P", cor: "Azul", quantidade: 500 });
    expect(n.coresImpressaoMax).toBe(0);
    expect(n.coresImpressao).toEqual([null]);
  });

  it("coresImprEfetiva: max 0 sempre resolve 0; max>=1 exige escolha", () => {
    const semImpr = item({ coresImpressaoMax: 0, coresImpressao: [null] });
    // Sem impressao configuravel: a faixa e sempre considerada escolhida (0).
    expect(coresImprEfetiva(semImpr, 0)).toBe(0);
    const comImpr = item({ coresImpressaoMax: 3, coresImpressao: [null, 2] });
    // Faixa sem escolha -> null (trava o envio); faixa com escolha -> o valor.
    expect(coresImprEfetiva(comImpr, 0)).toBeNull();
    expect(coresImprEfetiva(comImpr, 1)).toBe(2);
  });

  it("definirCoresImpressao grava a escolha presa ao max do item", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [500], coresImpressaoMax: 3 })));
    act(() => result.current.definirCoresImpressao(0, 0, 2));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(2);
    // Acima do max e preso no max (3); 0 vale ("sem impressao").
    act(() => result.current.definirCoresImpressao(0, 0, 9));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(3);
    act(() => result.current.definirCoresImpressao(0, 0, 0));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(0);
  });

  it("alterarQuantidade zera a escolha de uma faixa esvaziada", () => {
    const { result } = montar();
    act(() =>
      result.current.adicionar(item({ qtds: [500, 1000], coresImpressaoMax: 3, coresImpressao: [1, 2] })),
    );
    // Esvazia a 2a faixa: a escolha dela volta a null (faixa sem quantidade).
    act(() => result.current.alterarQuantidade(0, 1, 0));
    expect(result.current.itens[0].coresImpressao?.[1]).toBeNull();
    // A 1a faixa preserva a escolha.
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(1);
  });

  it("rotuloCoresImpr: 0 = sem impressao, 1 = 1 cor, N = N cores, null = vazio", () => {
    expect(rotuloCoresImpr(0)).toBe("Sem impressão");
    expect(rotuloCoresImpr(1)).toBe("1 cor");
    expect(rotuloCoresImpr(3)).toBe("3 cores");
    expect(rotuloCoresImpr(null)).toBe("");
  });
});
