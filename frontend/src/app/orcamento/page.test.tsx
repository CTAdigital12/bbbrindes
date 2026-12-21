import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { CartProvider, CROMIA, type ItemOrcamento } from "@/lib/cart";
import OrcamentoPage from "./page";

// Contrato do PAYLOAD de /orcamento para a feature Cromia: cada linha por faixa
// ganha um booleano `cromia`. Quando a faixa e Cromia, `cromia: true` e
// `coresImpressao: null`; caso contrario `cromia: false` e `coresImpressao` segue o
// numero de cores (0..max). O resto do shape (produtoSlug, nome, cor, quantidade,
// codigoSite) nao muda.

// useRouter().push e chamado no sucesso do envio. vi.hoisted evita o erro de
// referencia (a factory do vi.mock e icada acima dos imports).
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
// next/link vira um <a> simples (sem o contexto de router do Next no teste).
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

const STORAGE_KEY = "bbbrindes:orcamento";

function semearCarrinho(itens: Partial<ItemOrcamento>[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(itens));
}

function preencherFormulario() {
  fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Fulano" } });
  fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: "ACME" } });
  fireEvent.change(screen.getByLabelText("E-mail corporativo"), { target: { value: "a@b.co" } });
  fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "11999998888" } });
  fireEvent.click(screen.getByRole("checkbox"));
}

// Doc do cadastro (GET /api/produtos, depth=0) no recorte que a rede de seguranca le.
type DocCadastro = {
  slug: string;
  cores?: { nome: string }[];
  variacao?: {
    baseNaoPreencher?: boolean;
    acessorioNaoPreencher?: boolean;
    coresAcessorio?: { nome: string }[];
  };
  coresImpressaoMax?: number | null;
  temCromia?: boolean | null;
  quantidadeMinima?: number | null;
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// fetch simulado da /orcamento. A pagina faz DUAS chamadas: o GET do cadastro atual
// (rede de seguranca) e o POST do pedido. `cadastro`: lista de docs que o GET devolve;
// "falha" = o GET rejeita (rede/CORS); ausente = resposta sem `docs` (a rede trata
// como falha e nao bloqueia). `post`: resposta do POST (default 200 ok).
function mockFetch(opts: { cadastro?: DocCadastro[] | "falha"; post?: () => Response } = {}) {
  // Assinatura do fetch nos argumentos do mock (input, init) para o mock.calls
  // tipar certo: sem isso o vi.fn infere params [] e o acesso a calls[i][1] quebra.
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "POST") return opts.post ? opts.post() : json({ ok: true });
    if (!String(input).includes("/api/produtos")) return json({}, 404);
    if (opts.cadastro === "falha") throw new TypeError("Failed to fetch");
    return json(opts.cadastro ? { docs: opts.cadastro } : { ok: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

type FetchMock = ReturnType<typeof mockFetch>;

// So as chamadas de POST (o envio do pedido), ignorando o GET do cadastro.
const posts = (fetchMock: FetchMock) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

// Corpo do 1o POST enviado.
function corpoDoPost<T>(fetchMock: FetchMock): T {
  return JSON.parse(String(posts(fetchMock)[0]?.[1]?.body ?? "")) as T;
}

const consultasCadastro = (fetchMock: FetchMock) =>
  fetchMock.mock.calls.filter(([input]) => String(input).includes("/api/produtos"));

function renderPagina() {
  return render(
    <CartProvider>
      <OrcamentoPage />
    </CartProvider>,
  );
}

const enviar = () =>
  fireEvent.click(screen.getByRole("button", { name: /Enviar pedido de orçamento/i }));

beforeEach(() => {
  window.localStorage.clear();
  push.mockClear();
});
// vitest.config nao liga globals, entao o auto-cleanup do testing-library nao roda:
// desmonta a arvore entre os testes.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("payload de /orcamento com Cromia", () => {
  it("emite cromia:true + coresImpressao:null na faixa Cromia e cromia:false nas demais", async () => {
    semearCarrinho([
      // Item com Cromia escolhida (Cantil 110: tem Cromia E numero de cores).
      {
        produtoSlug: "cantil-110",
        nome: "Cantil 110",
        corBase: "Azul",
        qtds: [500],
        coresImpressao: [CROMIA],
        coresImpressaoMax: 6,
        temCromia: true,
      },
      // Item normal com 2 cores (sem Cromia).
      {
        produtoSlug: "squeeze-300ml",
        nome: "Squeeze 300ml",
        corBase: "Verde",
        qtds: [1000],
        coresImpressao: [2],
        coresImpressaoMax: 3,
      },
    ]);
    const fetchMock = mockFetch();

    renderPagina();

    // Os itens carregam do localStorage no efeito de montagem do CartProvider.
    await screen.findByText("Cantil 110");

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));

    const body = corpoDoPost<{
      itens: { produtoSlug: string; cromia: boolean; coresImpressao: number | null }[];
    }>(fetchMock);
    const porSlug = Object.fromEntries(body.itens.map((l) => [l.produtoSlug, l]));

    // Faixa Cromia: coresImpressao null + cromia true.
    expect(porSlug["cantil-110"].cromia).toBe(true);
    expect(porSlug["cantil-110"].coresImpressao).toBeNull();
    // Faixa normal: cromia false + numero de cores preservado.
    expect(porSlug["squeeze-300ml"].cromia).toBe(false);
    expect(porSlug["squeeze-300ml"].coresImpressao).toBe(2);
  });
});

describe("payload de /orcamento com corBase e corAcessorio", () => {
  it("manda corBase e corAcessorio quando o item os tem, e omite quando nao tem", async () => {
    semearCarrinho([
      // Composto garrafa x tampa: corBase + corAcessorio.
      {
        produtoSlug: "cantil-110",
        nome: "Cantil 110",
        corBase: "Preto",
        corAcessorio: "Creme",
        rotuloBase: "Garrafa",
        rotuloAcessorio: "Tampa",
        qtds: [500],
        coresImpressao: [0],
        coresImpressaoMax: 6,
      },
      // Sem tampa: so corBase (corAcessorio ausente).
      {
        produtoSlug: "squeeze-300ml",
        nome: "Squeeze 300ml",
        corBase: "Azul",
        qtds: [1000],
        coresImpressao: [0],
        coresImpressaoMax: 3,
      },
    ]);
    const fetchMock = mockFetch();

    renderPagina();

    await screen.findByText("Cantil 110");

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));

    const body = corpoDoPost<{
      itens: { produtoSlug: string; cor?: string; corBase?: string; corAcessorio?: string }[];
    }>(fetchMock);
    const porSlug = Object.fromEntries(body.itens.map((l) => [l.produtoSlug, l]));

    // Composto: labels separados chegam alem do `cor` combinado.
    expect(porSlug["cantil-110"].corBase).toBe("Preto");
    expect(porSlug["cantil-110"].corAcessorio).toBe("Creme");
    expect(porSlug["cantil-110"].cor).toBe("Garrafa preto · Tampa creme");

    // Sem tampa: corBase presente, corAcessorio ausente no JSON (undefined some).
    expect(porSlug["squeeze-300ml"].corBase).toBe("Azul");
    expect(porSlug["squeeze-300ml"].corAcessorio).toBeUndefined();
  });
});

describe("rede de seguranca: composto sem cor da base", () => {
  it("bloqueia o envio quando um item tem tampa (corAcessorio) mas nao tem corBase", async () => {
    // Item legado salvo no localStorage ANTES do fix da PDP: composto que escapou
    // com a cor da tampa preenchida e a garrafa (corBase) vazia. A PDP ja exige a
    // cor da base; esta rede pega esses itens antigos no gate de envio.
    semearCarrinho([
      {
        produtoSlug: "squeeze-113gc",
        nome: "Squeeze 550 Green Fibras",
        corAcessorio: "Green Fibras Palha",
        rotuloAcessorio: "Tampa",
        qtds: [100],
        coresImpressao: [1],
        coresImpressaoMax: 3,
      },
    ]);
    const fetchMock = mockFetch();

    renderPagina();

    await screen.findByText("Squeeze 550 Green Fibras");

    preencherFormulario();
    enviar();

    // Envio bloqueado: nenhum POST e a mensagem de erro aparece.
    await screen.findByText(/sem a cor da base/i);
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// REDE B: quantidade. Item sem nenhuma faixa preenchida ou abaixo do minimo trava
// o envio; quantidade 0 nunca vai no corpo; o `erro` do backend aparece na tela.
// ---------------------------------------------------------------------------
describe("rede de seguranca: quantidade", () => {
  const simples = (over: Partial<ItemOrcamento> = {}): Partial<ItemOrcamento> => ({
    produtoSlug: "copo-200",
    nome: "Copo 200",
    corBase: "Azul",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 2,
    ...over,
  });

  it("bloqueia o envio quando o item nao tem nenhuma faixa com quantidade", async () => {
    semearCarrinho([simples()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    // O cliente apaga a unica quantidade do item.
    fireEvent.change(screen.getByLabelText("Copo 200: quantidade obrigatória"), {
      target: { value: "" },
    });
    preencherFormulario();
    enviar();

    await screen.findByText(/Informe a quantidade deste item \(mínimo de 100 unidades\)/);
    await screen.findByText(/Revise as quantidades na lista de itens/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("bloqueia o envio quando a quantidade esta abaixo do minimo do item", async () => {
    semearCarrinho([simples({ quantidadeMinima: 500, qtds: [200] })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    preencherFormulario();
    enviar();

    await screen.findByText(/Cada quantidade deve ser no mínimo 500 unidades/);
    expect(posts(fetchMock)).toHaveLength(0);

    // Corrigida a quantidade, o envio passa.
    fireEvent.change(screen.getByLabelText("Copo 200: quantidade obrigatória"), {
      target: { value: "500" },
    });
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
  });

  it("bloqueia quando uma faixa opcional preenchida fica abaixo do minimo", async () => {
    semearCarrinho([simples({ qtds: [100, 40], coresImpressao: [1, 1] })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    preencherFormulario();
    enviar();

    await screen.findByText(/Cada quantidade deve ser no mínimo 100 unidades/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("nunca manda quantidade 0: faixa zerada nao vira linha do pedido", async () => {
    semearCarrinho([simples({ qtds: [100, 300], coresImpressao: [1, 2] })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    // O cliente zera a faixa opcional: sobra so a 1a.
    fireEvent.change(screen.getByLabelText("Copo 200: quantidade opcional 2"), {
      target: { value: "" },
    });
    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { quantidade: number }[] }>(fetchMock);
    expect(body.itens.map((l) => l.quantidade)).toEqual([100]);
    expect(body.itens.every((l) => l.quantidade > 0)).toBe(true);
  });

  it("mostra ao cliente o texto do campo `erro` quando o backend recusa o pedido", async () => {
    semearCarrinho([simples()]);
    const fetchMock = mockFetch({
      post: () =>
        json(
          {
            ok: false,
            erro: "Informe uma quantidade maior que zero em cada item.",
            campos: ["itens"],
          },
          400,
        ),
    });
    renderPagina();
    await screen.findByText("Copo 200");

    preencherFormulario();
    enviar();

    await screen.findByText(/Informe uma quantidade maior que zero em cada item\./);
    expect(posts(fetchMock)).toHaveLength(1);
    // O carrinho e mantido e o cliente nao e levado para a confirmacao.
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("Copo 200")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// REDE C: carrinho salvo x cadastro ATUAL do produto.
// ---------------------------------------------------------------------------
describe("rede de seguranca: carrinho salvo conferido contra o cadastro atual", () => {
  const SLUG_113 = "squeeze-550-ml-linha-ecologico-green-fibras-colors";
  // Cadastro do 113GC (tampa independente): garrafa em cores padrao, tampa em Green Fibras.
  const doc113: DocCadastro = {
    slug: SLUG_113,
    cores: [{ nome: "Preto" }, { nome: "Branco" }, { nome: "Café" }],
    variacao: {
      baseNaoPreencher: false,
      acessorioNaoPreencher: false,
      coresAcessorio: [{ nome: "Green Fibras Palha" }, { nome: "Green Fibras Lilás" }],
    },
    coresImpressaoMax: 6,
    temCromia: null,
    quantidadeMinima: 100,
  };
  const item113 = (over: Partial<ItemOrcamento> = {}): Partial<ItemOrcamento> => ({
    produtoSlug: SLUG_113,
    nome: "Squeeze 550 Green Fibras",
    corBase: "Preto",
    corAcessorio: "Green Fibras Palha",
    rotuloBase: "Garrafa",
    rotuloAcessorio: "Tampa",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 6,
    ...over,
  });

  it("consulta o cadastro com a mesma query publica do robo (slug in, depth 0)", async () => {
    semearCarrinho([item113()]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");

    await waitFor(() => expect(consultasCadastro(fetchMock)).toHaveLength(1));
    const [url, init] = consultasCadastro(fetchMock)[0];
    expect(String(url)).toBe(
      `http://localhost:3001/api/produtos?where[slug][in]=${SLUG_113}&limit=100&depth=0`,
    );
    expect(init?.method).toBe("GET");
  });

  it("carrinho antigo com tampa fora da paleta (113GC 'Tampa: Preto') fica marcado e nao envia", async () => {
    // Item salvo pela PDP antiga: tampa com o nome da cor da GARRAFA.
    semearCarrinho([item113({ corAcessorio: "Preto" })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");

    // O item ja aparece marcado ao abrir a pagina, com link para a PDP.
    const aviso = await screen.findByText(/Este item precisa ser atualizado/);
    const link = within(aviso).getByRole("link", { name: "Reabrir o produto" });
    expect(link.getAttribute("href")).toBe(`/produto/${SLUG_113}`);

    preencherFormulario();
    enviar();

    await screen.findByText(/Há itens que precisam ser atualizados/);
    expect(posts(fetchMock)).toHaveLength(0);

    // Removido o item invalido, o bloqueio some (carrinho vazio).
    fireEvent.click(screen.getByRole("button", { name: "Remover Squeeze 550 Green Fibras" }));
    await screen.findByText("Seu orçamento está vazio");
  });

  it("composto sem a cor da tampa (item do adicionar rapido antigo) fica marcado e nao envia", async () => {
    semearCarrinho([item113({ corAcessorio: undefined, rotuloAcessorio: undefined })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(/Este item precisa ser atualizado/);

    preencherFormulario();
    enviar();
    await screen.findByText(/Há itens que precisam ser atualizados/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("cor da base que nao existe mais no cadastro fica marcada e nao envia", async () => {
    semearCarrinho([item113({ corBase: "Roxo" })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(/Este item precisa ser atualizado/);

    preencherFormulario();
    enviar();
    await screen.findByText(/Há itens que precisam ser atualizados/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("produto que saiu do cadastro fica marcado como indisponivel e nao envia", async () => {
    semearCarrinho([item113()]);
    // A consulta responde, mas sem o produto (removido ou com outro slug).
    const fetchMock = mockFetch({ cadastro: [] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(/Este produto não está mais disponível no site/);

    preencherFormulario();
    enviar();
    await screen.findByText(/Há itens que precisam ser atualizados/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("item valido passa, comparando nome sem acento, caixa ou espaco sobrando", async () => {
    semearCarrinho([item113({ corBase: "cafe", corAcessorio: "  green  fibras LILAS " })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await waitFor(() => expect(consultasCadastro(fetchMock)).toHaveLength(1));
    expect(screen.queryByText(/Este item precisa ser atualizado/)).toBeNull();

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { corBase?: string; corAcessorio?: string }[] }>(fetchMock);
    // O formato do corpo nao muda: os nomes seguem como estavam no item.
    expect(body.itens[0].corBase).toBe("cafe");
    expect(body.itens[0].corAcessorio).toBe("  green  fibras LILAS ");
  });

  it("FALHA ABERTA: se a consulta do cadastro falhar, o cliente nao e bloqueado", async () => {
    // Mesmo item invalido do caso real: sem o cadastro, a rede nao tem como acusar.
    semearCarrinho([item113({ corAcessorio: "Preto" })]);
    const fetchMock = mockFetch({ cadastro: "falha" });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    expect(screen.queryByText(/Este item precisa ser atualizado/)).toBeNull();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/orcamento/sucesso"));
  });

  it("item antigo do adicionar rapido (sem impressao) passa a exigir a escolha de impressao", async () => {
    // Salvo pelo quick-add antigo: sem coresImpressaoMax, ia como "sem impressao".
    semearCarrinho([
      { produtoSlug: "copo-200", nome: "Copo 200", corBase: "Azul", qtds: [100], quantidadeMinima: 100 },
    ]);
    const fetchMock = mockFetch({
      cadastro: [
        { slug: "copo-200", cores: [{ nome: "Azul" }], coresImpressaoMax: 2, quantidadeMinima: 100 },
      ],
    });
    renderPagina();
    await screen.findByText("Copo 200");

    // Sincronizado com o cadastro, o seletor de impressao aparece sem escolha.
    const seletor = (await screen.findByLabelText(
      "Cores de impressão para 100 unidades",
    )) as HTMLSelectElement;
    expect(seletor.value).toBe("");

    preencherFormulario();
    enviar();
    await screen.findByText(/Escolha o número de cores de impressão de cada faixa marcada/);
    expect(posts(fetchMock)).toHaveLength(0);

    // Feita a escolha, o pedido vai com ela.
    fireEvent.change(seletor, { target: { value: "2" } });
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { coresImpressao: number | null; cromia: boolean }[] }>(
      fetchMock,
    );
    expect(body.itens[0].coresImpressao).toBe(2);
    expect(body.itens[0].cromia).toBe(false);
  });

  it("minimo do cadastro maior que o salvo no item trava a quantidade antiga", async () => {
    semearCarrinho([
      {
        produtoSlug: "copo-280g",
        nome: "Copo 280G",
        corBase: "Azul",
        qtds: [100],
        quantidadeMinima: 100,
        coresImpressao: [1],
        coresImpressaoMax: 2,
      },
    ]);
    const fetchMock = mockFetch({
      cadastro: [
        { slug: "copo-280g", cores: [{ nome: "Azul" }], coresImpressaoMax: 2, quantidadeMinima: 500 },
      ],
    });
    renderPagina();
    await screen.findByText("Copo 280G");
    await screen.findByText(/Cada quantidade deve ser no mínimo 500 unidades/);

    preencherFormulario();
    enviar();
    await screen.findByText(/Revise as quantidades na lista de itens/);
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// REDE D: produto SO CROMIA (sem numero de cores, com Cromia).
// ---------------------------------------------------------------------------
describe("rede de seguranca: produto so Cromia", () => {
  it("item antigo salvo como 'sem impressao' vai como Cromia, sem o cliente clicar", async () => {
    semearCarrinho([
      {
        produtoSlug: "chaveiro-1148",
        nome: "Chaveiro 1148",
        corBase: "cromia digital",
        qtds: [100],
        quantidadeMinima: 100,
        // Escolha antiga: "Sem impressao" (0), opcao que nao existe no catalogo do CRM.
        coresImpressao: [0],
        coresImpressaoMax: 0,
        temCromia: true,
      },
    ]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Chaveiro 1148");

    // O seletor so tem "Cromia", ja selecionada, sem "Sem impressao" nem "Selecione".
    const seletor = screen.getByLabelText(
      "Cores de impressão para 100 unidades",
    ) as HTMLSelectElement;
    expect(Array.from(seletor.options).map((o) => o.textContent)).toEqual(["Cromia"]);
    expect(seletor.value).toBe(String(CROMIA));

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { coresImpressao: number | null; cromia: boolean }[] }>(
      fetchMock,
    );
    expect(body.itens[0].cromia).toBe(true);
    expect(body.itens[0].coresImpressao).toBeNull();
  });

  it("item antigo SEM a flag de Cromia e corrigido pelo cadastro atual e vai como Cromia", async () => {
    semearCarrinho([
      // Salvo antes de o carrinho guardar temCromia: tratado como "sem impressao".
      { produtoSlug: "chaveiro-1148", nome: "Chaveiro 1148", corBase: "cromia digital", qtds: [100] },
    ]);
    const fetchMock = mockFetch({
      cadastro: [
        {
          slug: "chaveiro-1148",
          cores: [{ nome: "cromia digital" }],
          coresImpressaoMax: null,
          temCromia: true,
          quantidadeMinima: 100,
        },
      ],
    });
    renderPagina();
    await screen.findByText("Chaveiro 1148");
    // Depois de sincronizar com o cadastro o seletor aparece, ja em Cromia.
    const seletor = (await screen.findByLabelText(
      "Cores de impressão para 100 unidades",
    )) as HTMLSelectElement;
    expect(seletor.value).toBe(String(CROMIA));

    preencherFormulario();
    enviar();

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { coresImpressao: number | null; cromia: boolean }[] }>(
      fetchMock,
    );
    expect(body.itens[0].cromia).toBe(true);
    expect(body.itens[0].coresImpressao).toBeNull();
  });
});
