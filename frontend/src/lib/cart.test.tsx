import type { ReactNode } from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  CartProvider,
  useCart,
  coresDoItem,
  coresImprEfetiva,
  ehSoCromia,
  rotuloCoresImpr,
  sanearEscolhaImpressao,
  somaQtds,
  normalizarItem,
  CROMIA,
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

  it("alterarQuantidade GUARDA a escolha de uma faixa esvaziada (apagar pra redigitar)", () => {
    const { result } = montar();
    act(() =>
      result.current.adicionar(item({ qtds: [500, 1000], coresImpressaoMax: 3, coresImpressao: [1, 2] })),
    );
    // Esvazia a 2a faixa (o campo passa por 0 quando o cliente apaga pra redigitar):
    // a escolha dela fica guardada, e a faixa segue sem quantidade.
    act(() => result.current.alterarQuantidade(0, 1, 0));
    expect(result.current.itens[0].qtds).toEqual([500, 0]);
    expect(result.current.itens[0].coresImpressao).toEqual([1, 2]);
    // Redigitou: a escolha volta junto, sem precisar escolher de novo.
    act(() => result.current.alterarQuantidade(0, 1, 800));
    expect(result.current.itens[0].qtds).toEqual([500, 800]);
    expect(coresImprEfetiva(result.current.itens[0], 1)).toBe(2);
  });

  it("apagar e redigitar a UNICA faixa nao perde a escolha de impressao", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 6, coresImpressao: [1] })));
    // Digitacao real: apaga tudo (0) e digita 1, 10, 100.
    for (const q of [0, 1, 10, 100]) act(() => result.current.alterarQuantidade(0, 0, q));
    expect(result.current.itens[0].qtds).toEqual([100]);
    expect(result.current.itens[0].coresImpressao).toEqual([1]);
  });

  it("faixa que NUNCA teve escolha continua sem escolha depois de redigitar", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 6 })));
    for (const q of [0, 100]) act(() => result.current.alterarQuantidade(0, 0, q));
    expect(result.current.itens[0].coresImpressao).toEqual([null]);
    expect(coresImprEfetiva(result.current.itens[0], 0)).toBeNull();
  });

  it("a escolha guardada sobrevive a recarregar a pagina com o campo ainda vazio", () => {
    const { result, unmount } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 6, coresImpressao: [3] })));
    act(() => result.current.alterarQuantidade(0, 0, 0));
    unmount();
    // Nova montagem = recarga: le do localStorage e passa pelo normalizarItem.
    const { result: r2 } = montar();
    expect(r2.current.itens[0].qtds).toEqual([0]);
    expect(r2.current.itens[0].coresImpressao).toEqual([3]);
    act(() => r2.current.alterarQuantidade(0, 0, 250));
    expect(coresImprEfetiva(r2.current.itens[0], 0)).toBe(3);
  });

  it("normalizarItem: faixa vazia so fica quando guarda escolha e vem depois da ultima com quantidade", () => {
    const base = { produtoSlug: "p", nome: "P", coresImpressaoMax: 3 };
    // Faixa vazia NO FIM com escolha guardada: fica, na mesma posicao.
    let n = normalizarItem({ ...base, qtds: [500, 0], coresImpressao: [1, 2] });
    expect(n.qtds).toEqual([500, 0]);
    expect(n.coresImpressao).toEqual([1, 2]);
    // Vazia sem escolha entre a ultima com quantidade e a lembrada: fica pra manter a posicao.
    n = normalizarItem({ ...base, qtds: [500, 0, 0], coresImpressao: [1, null, 2] });
    expect(n.qtds).toEqual([500, 0, 0]);
    expect(n.coresImpressao).toEqual([1, null, 2]);
    // Vazia no fim SEM escolha: sai, como sempre.
    n = normalizarItem({ ...base, qtds: [500, 0], coresImpressao: [1, null] });
    expect(n.qtds).toEqual([500]);
    expect(n.coresImpressao).toEqual([1]);
    // Vazia ANTES de uma faixa com quantidade: compactada como sempre (a escolha dela sai).
    n = normalizarItem({ ...base, qtds: [0, 500], coresImpressao: [1, 2] });
    expect(n.qtds).toEqual([500]);
    expect(n.coresImpressao).toEqual([2]);
    // Escolha guardada invalida (acima do max) nao segura a faixa vazia.
    n = normalizarItem({ ...base, qtds: [500, 0], coresImpressao: [1, 9] });
    expect(n.qtds).toEqual([500]);
    // Nunca passa de 3 faixas.
    n = normalizarItem({ ...base, qtds: [500, 600, 700, 0], coresImpressao: [1, 1, 1, 2] });
    expect(n.qtds).toEqual([500, 600, 700]);
    // So Cromia nao guarda faixa vazia (a Cromia vale sempre, nao ha o que lembrar).
    n = normalizarItem({ produtoSlug: "p", nome: "P", coresImpressaoMax: 0, temCromia: true, qtds: [500, 0], coresImpressao: [CROMIA, CROMIA] });
    expect(n.qtds).toEqual([500]);
  });

  it("escolha lembrada NUNCA volta em faixa de outra posicao (apaga a 1a e a 3a, recarrega, digita na 2a)", () => {
    const { result, unmount } = montar();
    act(() =>
      result.current.adicionar(
        item({ qtds: [500, 300, 100], coresImpressaoMax: 3, coresImpressao: [1, 2, 3] }),
      ),
    );
    act(() => result.current.alterarQuantidade(0, 0, 0));
    act(() => result.current.alterarQuantidade(0, 2, 0));
    unmount();
    // Recarga: a faixa de 300 sobe para a 1a posicao levando a PROPRIA escolha (2). A
    // faixa vazia que guardava "3 cores" mudaria de posicao, entao nao e mantida.
    const { result: r2 } = montar();
    expect(r2.current.itens[0].qtds).toEqual([300]);
    expect(r2.current.itens[0].coresImpressao).toEqual([2]);
    // Digitar 100 na 2a faixa pede a escolha de novo: nada de "3 cores" ja marcado.
    act(() => r2.current.alterarQuantidade(0, 1, 100));
    expect(r2.current.itens[0].qtds).toEqual([300, 100]);
    expect(r2.current.itens[0].coresImpressao).toEqual([2, null]);
    expect(coresImprEfetiva(r2.current.itens[0], 1)).toBeNull();
  });

  it("apagar e redigitar na MESMA faixa mantem a escolha, com e sem recarregar (3 faixas)", () => {
    const tres = () => item({ qtds: [500, 300, 100], coresImpressaoMax: 3, coresImpressao: [1, 2, 3] });
    // Sem recarregar: faixa do meio.
    const a = montar();
    act(() => a.result.current.adicionar(tres()));
    act(() => a.result.current.alterarQuantidade(0, 1, 0));
    act(() => a.result.current.alterarQuantidade(0, 1, 350));
    expect(a.result.current.itens[0].qtds).toEqual([500, 350, 100]);
    expect(a.result.current.itens[0].coresImpressao).toEqual([1, 2, 3]);
    // Recarregando com a ULTIMA faixa vazia: as posicoes nao mudam, a escolha volta.
    act(() => a.result.current.alterarQuantidade(0, 2, 0));
    a.unmount();
    const b = montar();
    expect(b.result.current.itens[0].qtds).toEqual([500, 350, 0]);
    expect(b.result.current.itens[0].coresImpressao).toEqual([1, 2, 3]);
    act(() => b.result.current.alterarQuantidade(0, 2, 120));
    expect(b.result.current.itens[0].qtds).toEqual([500, 350, 120]);
    expect(coresImprEfetiva(b.result.current.itens[0], 2)).toBe(3);
  });

  it("normalizarItem: se a compactacao desloca alguma faixa, nenhuma faixa vazia e mantida", () => {
    const base = { produtoSlug: "p", nome: "P", coresImpressaoMax: 3 };
    // Vazia no inicio E no fim: a de 300 sobe; a vazia do fim trocaria de posicao.
    let n = normalizarItem({ ...base, qtds: [0, 300, 0], coresImpressao: [1, 2, 3] });
    expect(n.qtds).toEqual([300]);
    expect(n.coresImpressao).toEqual([2]);
    // Vazia no meio: a faixa de 100 sobe levando a propria escolha (regra de sempre).
    n = normalizarItem({ ...base, qtds: [500, 0, 100], coresImpressao: [1, 2, 3] });
    expect(n.qtds).toEqual([500, 100]);
    expect(n.coresImpressao).toEqual([1, 3]);
    // Mais de 3 posicoes no dado cru: a escolha da 4a posicao nao entra em lugar nenhum.
    n = normalizarItem({ ...base, qtds: [500, 0, 0, 0], coresImpressao: [1, null, null, 2] });
    expect(n.qtds).toEqual([500]);
    expect(n.coresImpressao).toEqual([1]);
  });

  it("normalizarItem e idempotente e nunca muda as faixas COM quantidade (ate 5 posicoes no dado cru)", () => {
    // Regra antiga (a da master) para as faixas com quantidade: filtra as positivas,
    // corta em 3 e leva a escolha saneada de cada uma. E o que vira linha do pedido.
    const linhasAntigas = (qtds: number[], ci: (number | null)[], max: number, cromia: boolean) =>
      qtds
        .map((n, i) => ({ n, i }))
        .filter(({ n }) => n > 0)
        .slice(0, 3)
        .map(({ n, i }) => [n, sanearEscolhaImpressao(ci[i], max, cromia)]);
    const configs = [
      { coresImpressaoMax: 3, temCromia: false },
      { coresImpressaoMax: 3, temCromia: true },
      { coresImpressaoMax: 0, temCromia: true },
      { coresImpressaoMax: 0, temCromia: false },
    ];
    const valoresQ = [0, 100];
    const valoresC: (number | null)[] = [null, 2, CROMIA];
    let casos = 0;
    for (const cfg of configs) {
      for (let len = 0; len <= 5; len++) {
        const total = Math.pow(valoresQ.length * valoresC.length, len);
        for (let cod = 0; cod < total; cod++) {
          const qtds: number[] = [];
          const ci: (number | null)[] = [];
          let resto = cod;
          for (let p = 0; p < len; p++) {
            const d = resto % (valoresQ.length * valoresC.length);
            resto = Math.floor(resto / (valoresQ.length * valoresC.length));
            qtds.push(valoresQ[d % valoresQ.length]);
            ci.push(valoresC[Math.floor(d / valoresQ.length)]);
          }
          const um = normalizarItem({ produtoSlug: "p", nome: "P", ...cfg, qtds, coresImpressao: ci });
          const dois = normalizarItem(um);
          expect(dois).toEqual(um);
          expect(um.qtds.length).toBeLessThanOrEqual(3);
          expect(um.coresImpressao).toHaveLength(um.qtds.length);
          const linhas = um.qtds
            .map((n, i) => [n, um.coresImpressao?.[i] ?? null])
            .filter(([n]) => (n as number) > 0);
          expect(linhas).toEqual(linhasAntigas(qtds, ci, cfg.coresImpressaoMax, cfg.temCromia));
          // Faixa vazia mantida fica SEMPRE na posicao original, com a escolha que foi
          // feita naquela mesma posicao (nunca a de outra faixa).
          um.qtds.forEach((n, i) => {
            if (n !== 0) return;
            expect(qtds[i]).toBe(0);
            expect(um.coresImpressao?.[i]).toBe(
              sanearEscolhaImpressao(ci[i], cfg.coresImpressaoMax, cfg.temCromia),
            );
          });
          casos++;
        }
      }
    }
    expect(casos).toBe(4 * (1 + 6 + 36 + 216 + 1296 + 7776));
  });

  it("rotuloCoresImpr: 0 = sem impressao, 1 = 1 cor, N = N cores, null = vazio", () => {
    expect(rotuloCoresImpr(0)).toBe("Sem impressão");
    expect(rotuloCoresImpr(1)).toBe("1 cor");
    expect(rotuloCoresImpr(3)).toBe("3 cores");
    expect(rotuloCoresImpr(null)).toBe("");
  });
});

describe("Cromia (sentinela CROMIA, OR exclusivo com o numero de cores)", () => {
  it("normalizarItem preserva o sentinela CROMIA quando o produto tem temCromia", () => {
    const n = normalizarItem({
      produtoSlug: "cantil-110",
      nome: "Cantil 110",
      qtds: [500, 1000],
      // slot 0 = Cromia (preservada); slot 1 = 9, acima do max 6 -> null.
      coresImpressao: [CROMIA, 9],
      coresImpressaoMax: 6,
      temCromia: true,
    });
    expect(n.temCromia).toBe(true);
    expect(n.coresImpressao).toEqual([CROMIA, null]);
  });

  it("normalizarItem descarta um CROMIA perdido em produto SEM temCromia", () => {
    const n = normalizarItem({
      produtoSlug: "p",
      nome: "P",
      qtds: [500],
      coresImpressao: [CROMIA],
      coresImpressaoMax: 6,
    });
    expect(n.temCromia).toBe(false);
    // Sem temCromia o sentinela nao e valido: vira null (faixa sem escolha).
    expect(n.coresImpressao).toEqual([null]);
  });

  it("normalizarItem ainda descarta valores fora de faixa num produto com Cromia", () => {
    const n = normalizarItem({
      produtoSlug: "cantil-110",
      nome: "Cantil 110",
      qtds: [500, 1000],
      coresImpressao: [7, 3],
      coresImpressaoMax: 6,
      temCromia: true,
    });
    // 7 > max 6 -> null; 3 valido; Cromia nao interfere nos numeros.
    expect(n.coresImpressao).toEqual([null, 3]);
  });

  it("rotuloCoresImpr devolve Cromia para o sentinela", () => {
    expect(rotuloCoresImpr(CROMIA)).toBe("Cromia");
  });

  it("coresImprEfetiva devolve CROMIA so em item com temCromia", () => {
    const comCromia = item({ coresImpressaoMax: 6, temCromia: true, coresImpressao: [CROMIA] });
    expect(coresImprEfetiva(comCromia, 0)).toBe(CROMIA);
    // Produto so com Cromia (max 0): a Cromia continua valida.
    const soCromia = item({ coresImpressaoMax: 0, temCromia: true, coresImpressao: [CROMIA] });
    expect(coresImprEfetiva(soCromia, 0)).toBe(CROMIA);
    // Sem temCromia, max 0: cai no comportamento antigo (sempre 0 = "sem impressao").
    const semCromia = item({ coresImpressaoMax: 0, coresImpressao: [null] });
    expect(coresImprEfetiva(semCromia, 0)).toBe(0);
  });

  it("definirCoresImpressao grava CROMIA em item com temCromia; numero desmarca a Cromia", () => {
    const { result } = montar();
    act(() =>
      result.current.adicionar(item({ qtds: [500], coresImpressaoMax: 6, temCromia: true })),
    );
    act(() => result.current.definirCoresImpressao(0, 0, CROMIA));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(CROMIA);
    // Escolher um numero ocupa a MESMA posicao: a Cromia sai (OR exclusivo).
    act(() => result.current.definirCoresImpressao(0, 0, 2));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(2);
    // E voltar pra Cromia desmarca o numero.
    act(() => result.current.definirCoresImpressao(0, 0, CROMIA));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(CROMIA);
  });

  it("definirCoresImpressao NAO grava CROMIA em item sem temCromia", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [500], coresImpressaoMax: 6 })));
    act(() => result.current.definirCoresImpressao(0, 0, CROMIA));
    // Sem temCromia o sentinela (-1) e preso em 0 pelo clamp, nunca fica CROMIA.
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(0);
  });

  it("persiste e recarrega o sentinela CROMIA do localStorage (clamp no reload)", () => {
    const primeira = montar();
    act(() =>
      primeira.result.current.adicionar(
        item({ qtds: [500], coresImpressaoMax: 6, temCromia: true, coresImpressao: [CROMIA] }),
      ),
    );
    primeira.unmount();
    // Nova montagem le do localStorage e normaliza: a Cromia sobrevive.
    const segunda = montar();
    expect(segunda.result.current.itens[0].temCromia).toBe(true);
    expect(segunda.result.current.itens[0].coresImpressao?.[0]).toBe(CROMIA);
  });
});

// Produto SO CROMIA (coresImpressaoMax 0 + temCromia): o catalogo do CRM so tem a
// linha Cromia, entao "sem impressao" nao existe. A Cromia vale sozinha, sem clique,
// inclusive em item antigo salvo como "sem impressao".
describe("produto so Cromia (max 0 + temCromia)", () => {
  it("ehSoCromia so e verdadeiro sem numero de cores e com Cromia", () => {
    expect(ehSoCromia({ coresImpressaoMax: 0, temCromia: true })).toBe(true);
    expect(ehSoCromia({ temCromia: true })).toBe(true);
    expect(ehSoCromia({ coresImpressaoMax: 2, temCromia: true })).toBe(false);
    expect(ehSoCromia({ coresImpressaoMax: 0, temCromia: false })).toBe(false);
    expect(ehSoCromia({ coresImpressaoMax: 0 })).toBe(false);
  });

  it("sanearEscolhaImpressao: so Cromia sempre devolve CROMIA; nos demais mantem as regras", () => {
    expect(sanearEscolhaImpressao(0, 0, true)).toBe(CROMIA);
    expect(sanearEscolhaImpressao(null, 0, true)).toBe(CROMIA);
    expect(sanearEscolhaImpressao(undefined, 0, true)).toBe(CROMIA);
    // Produto com numero de cores E Cromia: 0 ("sem impressao") continua valido.
    expect(sanearEscolhaImpressao(0, 3, true)).toBe(0);
    expect(sanearEscolhaImpressao(CROMIA, 3, true)).toBe(CROMIA);
    expect(sanearEscolhaImpressao(CROMIA, 3, false)).toBeNull();
    expect(sanearEscolhaImpressao(9, 3, false)).toBeNull();
    expect(sanearEscolhaImpressao(undefined, 3, false)).toBeNull();
  });

  it("normalizarItem converte 'sem impressao' (0) e escolha vazia em Cromia", () => {
    const n = normalizarItem({
      produtoSlug: "chaveiro-1148",
      nome: "Chaveiro 1148",
      qtds: [100, 200, 300],
      coresImpressao: [0, null, CROMIA],
      coresImpressaoMax: 0,
      temCromia: true,
    });
    expect(n.coresImpressao).toEqual([CROMIA, CROMIA, CROMIA]);
  });

  it("coresImprEfetiva devolve CROMIA mesmo com null ou 0 salvos", () => {
    expect(coresImprEfetiva(item({ coresImpressaoMax: 0, temCromia: true, coresImpressao: [null] }), 0)).toBe(CROMIA);
    expect(coresImprEfetiva(item({ coresImpressaoMax: 0, temCromia: true, coresImpressao: [0] }), 0)).toBe(CROMIA);
    expect(coresImprEfetiva(item({ coresImpressaoMax: 0, temCromia: true }), 0)).toBe(CROMIA);
  });

  it("adicionar sem escolha (adicionar rapido) ja grava Cromia; faixa nova tambem", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 0, temCromia: true })));
    expect(result.current.itens[0].coresImpressao).toEqual([CROMIA]);
    // Faixa nova com quantidade nasce em Cromia; faixa zerada perde a escolha.
    act(() => result.current.alterarQuantidade(0, 1, 300));
    expect(result.current.itens[0].coresImpressao).toEqual([CROMIA, CROMIA]);
    act(() => result.current.alterarQuantidade(0, 1, 0));
    expect(result.current.itens[0].coresImpressao).toEqual([CROMIA, null]);
  });

  it("definirCoresImpressao nao deixa sair da Cromia (nem 'sem impressao', nem limpar)", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 0, temCromia: true })));
    act(() => result.current.definirCoresImpressao(0, 0, 0));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(CROMIA);
    act(() => result.current.definirCoresImpressao(0, 0, null));
    expect(result.current.itens[0].coresImpressao?.[0]).toBe(CROMIA);
  });

  it("produto com numero de cores E Cromia nao muda: escolha continua obrigatoria", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ qtds: [100], coresImpressaoMax: 3, temCromia: true })));
    expect(result.current.itens[0].coresImpressao).toEqual([null]);
    expect(coresImprEfetiva(result.current.itens[0], 0)).toBeNull();
  });
});

describe("atualizarItens (sincronizacao com o cadastro)", () => {
  it("aplica a transformacao em todos os itens e persiste", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item({ corBase: "Azul" })));
    act(() => result.current.adicionar(item({ corBase: "Verde" })));
    act(() => result.current.atualizarItens((it) => ({ ...it, quantidadeMinima: 500 })));
    expect(result.current.itens.map((i) => i.quantidadeMinima)).toEqual([500, 500]);
    const salvo = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as ItemOrcamento[];
    expect(salvo.map((i) => i.quantidadeMinima)).toEqual([500, 500]);
  });

  it("mantem a MESMA lista quando nenhum item muda (nao regrava o carrinho)", () => {
    const { result } = montar();
    act(() => result.current.adicionar(item()));
    const antes = result.current.itens;
    act(() => result.current.atualizarItens((it) => it));
    expect(result.current.itens).toBe(antes);
  });
});
