import { describe, it, expect, afterEach, vi } from "vitest";
import { CROMIA, type ItemOrcamento } from "./cart";
import {
  aplicarCadastro,
  buscarCadastro,
  chaveDosSlugs,
  lerProdutoCadastro,
  minimoDoItem,
  normalizarNomeCor,
  problemaDoItem,
  problemaQuantidade,
  type Cadastro,
  type ProdutoCadastro,
} from "./validarCarrinho";

// Rede de seguranca do pedido: carrinho salvo x cadastro ATUAL do produto. Um item
// com cor que nao existe mais derruba o pedido INTEIRO no CRM, entao estas regras
// sao criticas. Tudo aqui e funcao pura (a consulta usa fetch simulado).

const SLUG_113 = "squeeze-550-ml-linha-ecologico-green-fibras-colors";

function produto(over: Partial<ProdutoCadastro> = {}): ProdutoCadastro {
  return {
    slug: SLUG_113,
    cores: ["Preto", "Branco", "Café", "Azul Royal"],
    baseNaoPreencher: false,
    acessorioLigado: true,
    coresAcessorio: ["Green Fibras Palha", "Green Fibras Lilás"],
    coresImpressaoMax: 6,
    temCromia: false,
    quantidadeMinima: 100,
    ...over,
  };
}

function cadastroCom(...produtos: ProdutoCadastro[]): Cadastro {
  return {
    consultados: new Set(produtos.map((p) => p.slug)),
    produtos: new Map(produtos.map((p) => [p.slug, p])),
  };
}

function item(over: Partial<ItemOrcamento> = {}): ItemOrcamento {
  return {
    produtoSlug: SLUG_113,
    nome: "Squeeze 550 Green Fibras",
    corBase: "Preto",
    corAcessorio: "Green Fibras Palha",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 6,
    temCromia: false,
    ...over,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("normalizarNomeCor (mesma comparacao do robo)", () => {
  it("ignora acento, caixa e espacos sobrando", () => {
    expect(normalizarNomeCor("  Green  Fibras LILÁS ")).toBe("green fibras lilas");
    expect(normalizarNomeCor("Café")).toBe("cafe");
    expect(normalizarNomeCor("Azul-Royal")).toBe(normalizarNomeCor("azul royal"));
    expect(normalizarNomeCor(undefined)).toBe("");
  });
});

describe("lerProdutoCadastro (recorte do doc do Payload)", () => {
  it("le cores, acessorio, impressao e minimo com os mesmos defaults do site", () => {
    const p = lerProdutoCadastro({
      slug: "x",
      cores: [{ nome: "Preto", codigo: "02" }, { nome: "" }, null],
      variacao: {
        baseNaoPreencher: false,
        acessorioNaoPreencher: false,
        coresAcessorio: [{ nome: "Green Fibras Palha" }],
      },
      coresImpressaoMax: 6,
      temCromia: null,
      quantidadeMinima: 50,
    });
    expect(p).toEqual({
      slug: "x",
      cores: ["Preto"],
      baseNaoPreencher: false,
      acessorioLigado: true,
      coresAcessorio: ["Green Fibras Palha"],
      coresImpressaoMax: 6,
      temCromia: false,
      quantidadeMinima: 50,
    });
  });

  it("produto antigo sem `variacao`: acessorio desligado, sem impressao, minimo 100", () => {
    const p = lerProdutoCadastro({ slug: "y", cores: [{ nome: "Azul" }] });
    expect(p?.acessorioLigado).toBe(false);
    expect(p?.coresAcessorio).toEqual([]);
    expect(p?.coresImpressaoMax).toBe(0);
    expect(p?.temCromia).toBe(false);
    expect(p?.quantidadeMinima).toBe(100);
  });

  it("doc sem slug nao entra", () => {
    expect(lerProdutoCadastro({ cores: [] })).toBeNull();
    expect(lerProdutoCadastro(null)).toBeNull();
  });
});

describe("problemaDoItem", () => {
  const cad = cadastroCom(produto());

  it("item valido (tampa da paleta da tampa) passa", () => {
    expect(problemaDoItem(item(), cad)).toBeNull();
  });

  it("compara sem acento e sem diferenca de caixa", () => {
    expect(problemaDoItem(item({ corBase: "cafe", corAcessorio: "GREEN FIBRAS LILAS" }), cad)).toBeNull();
  });

  it("caso real 113GC: tampa salva com a cor da garrafa (fora da paleta da tampa)", () => {
    const prob = problemaDoItem(item({ corAcessorio: "Preto" }), cad);
    expect(prob?.tipo).toBe("cores");
    expect(prob?.mensagem).toMatch(/não batem com o cadastro atual do produto\. Remova este item/);
  });

  it("produto com acessorio ligado e item SEM cor de acessorio", () => {
    expect(problemaDoItem(item({ corAcessorio: undefined }), cad)?.tipo).toBe("cores");
    expect(problemaDoItem(item({ corAcessorio: "  " }), cad)?.tipo).toBe("cores");
  });

  it("cor da base que nao existe no cadastro", () => {
    expect(problemaDoItem(item({ corBase: "Roxo" }), cad)?.tipo).toBe("cores");
  });

  it("produto com cor de base a escolher e item sem corBase", () => {
    expect(problemaDoItem(item({ corBase: undefined }), cad)?.tipo).toBe("cores");
  });

  it("produto sem cores (ou base 'nao preencher') aceita item sem corBase", () => {
    const semCor = cadastroCom(produto({ cores: [], acessorioLigado: false, coresAcessorio: [] }));
    expect(problemaDoItem(item({ corBase: undefined, corAcessorio: undefined }), semCor)).toBeNull();
    const corUnica = cadastroCom(
      produto({ baseNaoPreencher: true, acessorioLigado: false, coresAcessorio: [] }),
    );
    expect(problemaDoItem(item({ corBase: undefined, corAcessorio: undefined }), corUnica)).toBeNull();
  });

  it("acessorio desligado no cadastro e item ainda com cor de acessorio", () => {
    const simples = cadastroCom(produto({ acessorioLigado: false, coresAcessorio: [] }));
    expect(problemaDoItem(item(), simples)?.tipo).toBe("cores");
    expect(problemaDoItem(item({ corAcessorio: undefined }), simples)).toBeNull();
  });

  it("acessorio ligado SEM paleta (cadastro incompleto): nao bloqueia o cliente", () => {
    const semPaleta = cadastroCom(produto({ coresAcessorio: [] }));
    expect(problemaDoItem(item({ corAcessorio: "Preto" }), semPaleta)).toBeNull();
    expect(problemaDoItem(item({ corAcessorio: undefined }), semPaleta)).toBeNull();
  });

  it("produto consultado que nao voltou: indisponivel", () => {
    const vazio: Cadastro = { consultados: new Set([SLUG_113]), produtos: new Map() };
    const prob = problemaDoItem(item(), vazio);
    expect(prob?.tipo).toBe("produto");
    expect(prob?.mensagem).toMatch(/não está mais disponível/);
  });

  it("FALHA ABERTA: sem cadastro, ou slug nao consultado, nao acusa nada", () => {
    expect(problemaDoItem(item({ corAcessorio: "Preto" }), null)).toBeNull();
    const outro = cadastroCom(produto({ slug: "outro-produto" }));
    expect(problemaDoItem(item({ corAcessorio: "Preto" }), outro)).toBeNull();
  });
});

describe("aplicarCadastro (sincroniza impressao e minimo)", () => {
  it("devolve o MESMO objeto quando nada muda", () => {
    const it0 = item();
    expect(aplicarCadastro(it0, cadastroCom(produto()))).toBe(it0);
    expect(aplicarCadastro(it0, null)).toBe(it0);
    expect(aplicarCadastro(it0, cadastroCom(produto({ slug: "outro" })))).toBe(it0);
  });

  it("item antigo do adicionar rapido (sem impressao) passa a pedir a escolha", () => {
    const antigo = item({ coresImpressao: [null], coresImpressaoMax: 0, temCromia: false });
    const novo = aplicarCadastro(antigo, cadastroCom(produto()));
    expect(novo.coresImpressaoMax).toBe(6);
    expect(novo.coresImpressao).toEqual([null]);
  });

  it("descarta o 0 que nao foi escolha do cliente (item salvo sem impressao configuravel)", () => {
    const antigo = item({ coresImpressao: [0], coresImpressaoMax: 0, temCromia: false });
    expect(aplicarCadastro(antigo, cadastroCom(produto())).coresImpressao).toEqual([null]);
  });

  it("preserva a escolha que ainda cabe e limpa a que passou do novo maximo", () => {
    const it0 = item({ qtds: [100, 200], coresImpressao: [2, 6], coresImpressaoMax: 6 });
    const novo = aplicarCadastro(it0, cadastroCom(produto({ coresImpressaoMax: 4 })));
    expect(novo.coresImpressaoMax).toBe(4);
    expect(novo.coresImpressao).toEqual([2, null]);
  });

  it("produto que virou so Cromia: toda faixa com quantidade vira Cromia", () => {
    const antigo = item({ qtds: [100, 0], coresImpressao: [0, null], coresImpressaoMax: 0 });
    const novo = aplicarCadastro(
      antigo,
      cadastroCom(produto({ coresImpressaoMax: 0, temCromia: true })),
    );
    expect(novo.temCromia).toBe(true);
    expect(novo.coresImpressao).toEqual([CROMIA, null]);
  });

  it("atualiza o minimo do item pelo do cadastro, sem mexer na escolha de impressao", () => {
    const novo = aplicarCadastro(item(), cadastroCom(produto({ quantidadeMinima: 500 })));
    expect(novo.quantidadeMinima).toBe(500);
    expect(novo.coresImpressao).toEqual([1]);
  });
});

describe("problemaQuantidade", () => {
  it("vazio quando nenhuma faixa tem quantidade", () => {
    expect(problemaQuantidade(item({ qtds: [] }))).toBe("vazio");
    expect(problemaQuantidade(item({ qtds: [0, 0, 0] }))).toBe("vazio");
  });

  it("minimo quando a 1a faixa ou uma opcional preenchida fica abaixo do minimo", () => {
    expect(problemaQuantidade(item({ qtds: [99] }))).toBe("minimo");
    expect(problemaQuantidade(item({ qtds: [100, 50] }))).toBe("minimo");
    expect(problemaQuantidade(item({ qtds: [0, 300] }))).toBe("minimo");
    expect(problemaQuantidade(item({ qtds: [200], quantidadeMinima: 500 }))).toBe("minimo");
  });

  it("ok com a 1a no minimo e opcionais vazias ou no minimo", () => {
    expect(problemaQuantidade(item({ qtds: [100] }))).toBeNull();
    expect(problemaQuantidade(item({ qtds: [100, 0, 300] }))).toBeNull();
  });

  it("minimoDoItem cai em 100 quando o item nao traz o minimo", () => {
    expect(minimoDoItem(item({ quantidadeMinima: undefined }))).toBe(100);
    expect(minimoDoItem(item({ quantidadeMinima: 50 }))).toBe(50);
    expect(problemaQuantidade(item({ quantidadeMinima: undefined, qtds: [99] }))).toBe("minimo");
  });
});

describe("buscarCadastro (consulta publica, falha aberta)", () => {
  const resposta = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  it("monta a mesma query do robo e devolve os produtos por slug", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      resposta({ docs: [{ slug: "a", cores: [{ nome: "Azul" }] }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const cad = await buscarCadastro(["b", "a", "a", ""]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://localhost:3001/api/produtos?where[slug][in]=b,a&limit=100&depth=0",
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(cad?.consultados).toEqual(new Set(["a", "b"]));
    expect(cad?.produtos.get("a")?.cores).toEqual(["Azul"]);
    // "b" foi consultado e nao voltou: produto que nao existe mais.
    expect(cad?.produtos.has("b")).toBe(false);
  });

  it("divide carrinho grande em mais de uma consulta", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      resposta({ docs: [] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const slugs = Array.from({ length: 45 }, (_, i) => `p-${i}`);

    const cad = await buscarCadastro(slugs);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cad?.consultados.size).toBe(45);
  });

  it("devolve null (falha aberta) em erro de rede, HTTP de erro ou corpo sem docs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    expect(await buscarCadastro(["a"])).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => resposta({ errors: [] }, 500)));
    expect(await buscarCadastro(["a"])).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => resposta({ ok: true })));
    expect(await buscarCadastro(["a"])).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect(await buscarCadastro(["a"])).toBeNull();
  });

  it("sem slug valido nao consulta nada", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await buscarCadastro(["", "  "])).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("chaveDosSlugs e estavel (unicos e ordenados)", () => {
    expect(chaveDosSlugs(["b", "a", "b", ""])).toBe("a,b");
    expect(chaveDosSlugs([])).toBe("");
  });
});
