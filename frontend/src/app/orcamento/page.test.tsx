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

// Textos fixos dos avisos de bloqueio.
const RESUMO = /Seu pedido ainda NÃO foi enviado/;
const ITEM_TRAVA = /Este item trava o envio do pedido/;

beforeEach(() => {
  window.localStorage.clear();
  // O rascunho do formulario mora no sessionStorage: zera entre os testes.
  window.sessionStorage.clear();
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

    // Envio bloqueado: nenhum POST, o resumo avisa e o item traz o motivo e o botao
    // de remover.
    await screen.findByText(RESUMO);
    expect(screen.getByText(/Este item está sem a cor da base/)).toBeTruthy();
    expect(posts(fetchMock)).toHaveLength(0);

    // Um clique no botao do aviso tira o item (carrinho vazio).
    fireEvent.click(
      screen.getByRole("button", { name: "Remover este item: Squeeze 550 Green Fibras" }),
    );
    await screen.findByText("Seu orçamento está vazio");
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
    await screen.findByText(RESUMO);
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

    // O item ja aparece marcado ao abrir a pagina: diz que trava o envio, traz o
    // botao de remover e o caminho pra refazer na PDP.
    const aviso = (await screen.findByText(ITEM_TRAVA)).closest(".orc-aviso") as HTMLElement;
    within(aviso).getByText(/As cores salvas neste item não batem com o cadastro atual/);
    within(aviso).getByRole("button", { name: "Remover este item: Squeeze 550 Green Fibras" });
    const link = within(aviso).getByRole("link", { name: "Remover e escolher as cores de novo" });
    expect(link.getAttribute("href")).toBe(`/produto/${SLUG_113}`);

    preencherFormulario();
    enviar();

    await screen.findByText(RESUMO);
    expect(posts(fetchMock)).toHaveLength(0);

    // Removido o item invalido, o bloqueio some (carrinho vazio).
    fireEvent.click(screen.getByRole("button", { name: "Remover Squeeze 550 Green Fibras" }));
    await screen.findByText("Seu orçamento está vazio");
  });

  it("item ja acusado pelo cadastro continua travado quando a conferencia do envio falha (consulta vencida + rede fora)", async () => {
    // A primeira barreira (item ja marcado ao abrir a pagina) tem que segurar sozinha:
    // a conferencia de dentro do envio e falha aberta e, sem rede, nao acusa nada.
    semearCarrinho([item113({ corAcessorio: "Preto" })]);
    let rede = true;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST") return json({ ok: true });
      void input;
      if (!rede) throw new TypeError("Failed to fetch");
      return json({ docs: [doc113] });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(ITEM_TRAVA);

    // Passam 3 minutos (a consulta guardada vence) e a rede cai.
    const agora = Date.now();
    const relogio = vi.spyOn(Date, "now").mockReturnValue(agora + 3 * 60 * 1000);
    rede = false;
    try {
      preencherFormulario();
      enviar();
      await screen.findByText(RESUMO);
      await new Promise((r) => setTimeout(r, 30));
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
      expect(push).not.toHaveBeenCalled();
    } finally {
      relogio.mockRestore();
    }
  });

  // SEGUNDA conferencia (a de dentro do envio): a consulta ao abrir a pagina falhou,
  // entao nada foi marcado; a do clique responde e tem que barrar sozinha.
  describe("a consulta ao abrir falhou e a do clique respondeu", () => {
    const docCopo: DocCadastro = {
      slug: "copo-200",
      cores: [{ nome: "Azul" }],
      coresImpressaoMax: 2,
      quantidadeMinima: 500,
    };
    const copoSalvo = (over: Partial<ItemOrcamento> = {}): Partial<ItemOrcamento> => ({
      produtoSlug: "copo-200",
      nome: "Copo 200",
      corBase: "Azul",
      qtds: [500],
      quantidadeMinima: 100,
      coresImpressao: [1],
      coresImpressaoMax: 2,
      ...over,
    });
    it.each([
      ["cor que nao bate com o cadastro", [item113({ corAcessorio: "Preto" })], [doc113], "Squeeze 550 Green Fibras", ITEM_TRAVA],
      ["quantidade abaixo do minimo atual do cadastro", [copoSalvo({ qtds: [100] })], [docCopo], "Copo 200", /Cada quantidade deve ser no mínimo 500 unidades/],
      ["faixa sem escolha de impressao depois de sincronizar", [copoSalvo({ coresImpressao: undefined, coresImpressaoMax: undefined })], [docCopo], "Copo 200", /escolha as cores de impressão da faixa de 500 unidades/],
    ])("%s: nada e enviado", async (_nome, itens, docs, nome, aviso) => {
      semearCarrinho(itens);
      let consultas = 0;
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if ((init?.method ?? "GET") === "POST") return json({ ok: true });
        void input;
        consultas++;
        if (consultas === 1) throw new TypeError("Failed to fetch");
        return json({ docs });
      });
      vi.stubGlobal("fetch", fetchMock);
      renderPagina();
      await screen.findByText(nome);
      await waitFor(() => expect(consultas).toBe(1));
      expect(screen.queryByText(ITEM_TRAVA)).toBeNull();

      preencherFormulario();
      enviar();
      await screen.findByText(RESUMO);
      expect(screen.getAllByText(aviso).length).toBeGreaterThan(0);
      await new Promise((r) => setTimeout(r, 30));
      expect(consultas).toBe(2);
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
      expect(push).not.toHaveBeenCalled();
    });
  });

  it("composto sem a cor da tampa (item do adicionar rapido antigo) fica marcado e nao envia", async () => {
    semearCarrinho([item113({ corAcessorio: undefined, rotuloAcessorio: undefined })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(ITEM_TRAVA);

    preencherFormulario();
    enviar();
    await screen.findByText(RESUMO);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("cor da base que nao existe mais no cadastro fica marcada e nao envia", async () => {
    semearCarrinho([item113({ corBase: "Roxo" })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await screen.findByText(ITEM_TRAVA);

    preencherFormulario();
    enviar();
    await screen.findByText(RESUMO);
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
    await screen.findByText(RESUMO);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("item valido passa, comparando nome sem acento, caixa ou espaco sobrando", async () => {
    semearCarrinho([item113({ corBase: "cafe", corAcessorio: "  green  fibras LILAS " })]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    await waitFor(() => expect(consultasCadastro(fetchMock)).toHaveLength(1));
    expect(screen.queryByText(ITEM_TRAVA)).toBeNull();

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
    expect(screen.queryByText(ITEM_TRAVA)).toBeNull();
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
    await screen.findByText(RESUMO);
    screen.getByText(/escolha as cores de impressão da faixa de 100 unidades/);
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
    await screen.findByText(RESUMO);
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

// ---------------------------------------------------------------------------
// AVISOS E ARMADILHAS: ninguem pode achar que enviou sem ter enviado. Todo clique
// que nao envia mostra o resumo "Seu pedido ainda NAO foi enviado" com o que falta.
// ---------------------------------------------------------------------------
describe("avisos de bloqueio: o cliente ve que o pedido NAO foi enviado", () => {
  const copo = (over: Partial<ItemOrcamento> = {}): Partial<ItemOrcamento> => ({
    produtoSlug: "copo-200",
    nome: "Copo 200",
    corBase: "Azul",
    codigoSite: "200C",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 2,
    ...over,
  });
  const campo = (rotulo: string) => screen.getByLabelText(rotulo) as HTMLInputElement;
  // Texto do erro ligado ao campo por aria-describedby.
  const erroDoCampo = (el: HTMLElement) =>
    document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent ?? null;

  it("e-mail invalido: texto no campo, aria-invalid, resumo e foco no campo; nada e enviado", async () => {
    semearCarrinho([copo()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    preencherFormulario();
    fireEvent.change(campo("E-mail corporativo"), { target: { value: "teste@example" } });
    // Antes do clique nada e acusado.
    expect(campo("E-mail corporativo").getAttribute("aria-invalid")).toBeNull();
    enviar();

    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    expect(resumo.getAttribute("role")).toBe("alert");
    const email = campo("E-mail corporativo");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(erroDoCampo(email)).toMatch(/Informe um e-mail válido/);
    // O resumo lista a pendencia com link para o campo.
    const link = within(resumo).getByRole("link", { name: /Informe um e-mail válido/ });
    expect(link.getAttribute("href")).toBe("#f-email");
    expect(within(resumo).getAllByRole("listitem")).toHaveLength(1);
    // Foco no primeiro (e unico) campo com problema.
    expect(document.activeElement).toBe(email);
    expect(posts(fetchMock)).toHaveLength(0);

    // Corrigido o e-mail, o erro some na hora e a pagina lembra de clicar de novo.
    fireEvent.change(email, { target: { value: "teste@example.invalid" } });
    expect(screen.queryByText(RESUMO)).toBeNull();
    expect(campo("E-mail corporativo").getAttribute("aria-invalid")).toBeNull();
    screen.getByText(/Tudo certo agora/);
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
  });

  it("WhatsApp vazio: texto no campo e foco nele", async () => {
    semearCarrinho([copo()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    preencherFormulario();
    fireEvent.change(campo("WhatsApp"), { target: { value: "" } });
    enviar();

    await screen.findByText(RESUMO);
    const tel = campo("WhatsApp");
    expect(tel.getAttribute("aria-invalid")).toBe("true");
    expect(erroDoCampo(tel)).toMatch(/Informe seu WhatsApp com DDD/);
    expect(document.activeElement).toBe(tel);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("formulario em branco: um texto por campo, o aceite, e o foco vai para o primeiro campo", async () => {
    semearCarrinho([copo()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    enviar();

    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    expect(within(resumo).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Informe seu nome.",
      "Informe o nome da empresa.",
      "Informe seu e-mail.",
      "Informe seu WhatsApp com DDD.",
      "Marque o aceite da Política de Privacidade.",
    ]);
    expect(erroDoCampo(campo("Nome"))).toBe("Informe seu nome.");
    expect(erroDoCampo(campo("Empresa"))).toBe("Informe o nome da empresa.");
    expect(document.activeElement).toBe(campo("Nome"));
    const aceite = screen.getByRole("checkbox");
    expect(aceite.getAttribute("aria-invalid")).toBe("true");
    expect(erroDoCampo(aceite)).toMatch(/marque o aceite da Política de Privacidade/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("bloqueio so de item: o foco vai para o resumo, que leva ate a quantidade", async () => {
    semearCarrinho([copo()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    const qtd = campo("Copo 200: quantidade obrigatória");
    fireEvent.change(qtd, { target: { value: "" } });
    preencherFormulario();
    enviar();

    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    expect(document.activeElement).toBe(resumo);
    const link = within(resumo).getByRole("link", {
      name: "Cód. 200C (Cor azul): informe a quantidade (mínimo de 100 unidades).",
    });
    expect(link.getAttribute("href")).toBe(`#${qtd.id}`);
    fireEvent.click(link);
    expect(document.activeElement).toBe(qtd);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("quantidade vazia nao parece preenchida: o texto de exemplo diz 'mín.'", async () => {
    semearCarrinho([copo({ quantidadeMinima: 1000, qtds: [1000] })]);
    mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    expect(campo("Copo 200: quantidade obrigatória").placeholder).toBe("mín. 1.000");
    expect(campo("Copo 200: quantidade opcional 2").placeholder).toBe("Opcional");
  });

  it("apagar e redigitar a quantidade NAO perde a escolha de impressao, e o pedido vai", async () => {
    semearCarrinho([copo({ coresImpressao: [2] })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");

    const qtd = campo("Copo 200: quantidade obrigatória");
    fireEvent.change(qtd, { target: { value: "" } });
    // Sem quantidade o seletor some da tela.
    expect(screen.queryByLabelText(/Cores de impressão para/)).toBeNull();
    for (const v of ["1", "10", "100"]) fireEvent.change(qtd, { target: { value: v } });
    const seletor = screen.getByLabelText(
      "Cores de impressão para 100 unidades",
    ) as HTMLSelectElement;
    expect(seletor.value).toBe("2");

    preencherFormulario();
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { quantidade: number; coresImpressao: number | null }[] }>(
      fetchMock,
    );
    expect(body.itens).toHaveLength(1);
    expect(body.itens[0].quantidade).toBe(100);
    expect(body.itens[0].coresImpressao).toBe(2);
  });

  it("faixa vazia com escolha guardada nunca vira linha do pedido", async () => {
    semearCarrinho([copo({ qtds: [100, 300], coresImpressao: [1, 2] })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    // Apaga a faixa opcional e NAO redigita: a escolha fica guardada, a faixa nao vai.
    fireEvent.change(campo("Copo 200: quantidade opcional 2"), { target: { value: "" } });
    preencherFormulario();
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { quantidade: number; coresImpressao: number | null }[] }>(
      fetchMock,
    );
    expect(body.itens.map((l) => [l.quantidade, l.coresImpressao])).toEqual([[100, 1]]);
  });

  it("falha do envio diz com todas as letras que o pedido NAO foi enviado", async () => {
    semearCarrinho([copo()]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST") throw new TypeError("Failed to fetch");
      void input;
      return json({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    enviar();
    const falha = (await screen.findByText("Seu pedido NÃO foi enviado.")).closest(
      ".orc-aviso",
    ) as HTMLElement;
    expect(falha.getAttribute("role")).toBe("alert");
    within(falha).getByText(/Não foi possível enviar agora/);
    within(falha).getByRole("link", { name: "Falar no WhatsApp" });
    expect(push).not.toHaveBeenCalled();
  });

  // A trava de cores de impressao tem que barrar o envio SOZINHA, na primeira
  // barreira: com a consulta do cadastro indisponivel a segunda conferencia nao roda
  // (falha aberta), entao nada mais seguraria a faixa sem escolha.
  it.each([
    ["a consulta rejeita (rede)", "falha" as const],
    ["a consulta responde sem a lista", undefined],
  ])("faixa com quantidade e SEM escolha de impressao nao envia quando %s", async (_nome, cadastro) => {
    semearCarrinho([copo({ coresImpressao: [null] })]);
    const fetchMock = mockFetch({ cadastro });
    renderPagina();
    await screen.findByText("Copo 200");
    const seletor = screen.getByLabelText("Cores de impressão para 100 unidades") as HTMLSelectElement;
    expect(seletor.value).toBe("");

    preencherFormulario();
    enviar();
    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    within(resumo).getByText(/escolha as cores de impressão da faixa de 100 unidades/);
    // Da tempo de qualquer envio indevido acontecer antes de contar.
    await waitFor(() => expect(consultasCadastro(fetchMock).length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 30));
    expect(posts(fetchMock)).toHaveLength(0);
    expect(push).not.toHaveBeenCalled();

    // Feita a escolha, o pedido vai (a trava nao ficou mais rigida do que era).
    fireEvent.change(seletor, { target: { value: "1" } });
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
  });

  it("escolha lembrada nao volta em outra faixa: depois de recarregar, a faixa redigitada pede a escolha e nada e enviado", async () => {
    // Estado gravado por quem tinha 500/300/100 com 1/2/3 cores e apagou a 1a e a 3a.
    semearCarrinho([copo({ qtds: [0, 300, 0], coresImpressao: [1, 2, 3], coresImpressaoMax: 3 })]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    // A faixa de 300 sobe para a 1a posicao com a propria escolha.
    expect(campo("Copo 200: quantidade obrigatória").value).toBe("300");
    expect(
      (screen.getByLabelText("Cores de impressão para 300 unidades") as HTMLSelectElement).value,
    ).toBe("2");

    fireEvent.change(campo("Copo 200: quantidade opcional 2"), { target: { value: "100" } });
    const novo = screen.getByLabelText("Cores de impressão para 100 unidades") as HTMLSelectElement;
    // Nada de "3 cores" ja marcado: a escolha era de outra posicao.
    expect(novo.value).toBe("");

    preencherFormulario();
    enviar();
    await screen.findByText(RESUMO);
    screen.getByText(/escolha as cores de impressão da faixa de 100 unidades/);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("pedido ACEITO continua sendo sucesso quando gravar o retrato do pedido falha (cota do navegador)", async () => {
    semearCarrinho([copo()]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    // Retrato antigo de outro pedido: nao pode sobrar para a tela de confirmacao.
    window.localStorage.setItem("bbbrindes:ultimo-pedido", JSON.stringify({ total: 1 }));

    const original = Storage.prototype.setItem;
    const espia = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, chave: string, valor: string) {
        if (chave === "bbbrindes:ultimo-pedido") {
          throw new DOMException("cota excedida", "QuotaExceededError");
        }
        return original.call(this, chave, valor);
      });
    try {
      enviar();
      await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
      // O backend aceitou: e sucesso, com redirecionamento e carrinho limpo.
      await waitFor(() => expect(push).toHaveBeenCalledWith("/orcamento/sucesso"));
      expect(screen.queryByText("Seu pedido NÃO foi enviado.")).toBeNull();
      await waitFor(() =>
        expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null")).toEqual([]),
      );
      // Sem carrinho nao ha botao para reenviar: nenhum pedido duplicado.
      expect(screen.queryByRole("button", { name: /Enviar pedido de orçamento/i })).toBeNull();
      expect(posts(fetchMock)).toHaveLength(1);
      expect(window.localStorage.getItem("bbbrindes:ultimo-pedido")).toBeNull();
    } finally {
      espia.mockRestore();
    }
  });

  // Em notebook o formulario preso na rolagem pode ficar mais alto que a tela. As
  // caixas que aparecem depois do clique ("Tudo certo agora" e a falha do envio)
  // ficam EMBAIXO do botao, e o formulario passa a se prender pelo pe (classe
  // .orc-form-pe + a altura livre medida), pra botao e caixa nunca sairem da tela.
  it("corrigida a pendencia: 'Tudo certo agora' fica embaixo do botao e o formulario se prende pelo pe", async () => {
    semearCarrinho([copo()]);
    mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    const form = document.querySelector("form.form") as HTMLFormElement;
    preencherFormulario();
    fireEvent.change(campo("E-mail corporativo"), { target: { value: "teste@example" } });
    // Antes do clique o formulario e o de sempre.
    expect(form.className).toBe("form");
    enviar();
    await screen.findByText(RESUMO);
    // Bloqueado: solto na rolagem, pro resumo do topo poder ser alcancado.
    expect(form.classList.contains("orc-form-livre")).toBe(true);
    expect(form.classList.contains("orc-form-pe")).toBe(false);

    fireEvent.change(campo("E-mail corporativo"), { target: { value: "teste@example.invalid" } });
    const certo = screen.getByText(/Tudo certo agora/).closest(".orc-aviso") as HTMLElement;
    const botao = screen.getByRole("button", { name: /Enviar pedido de orçamento/i });
    expect(botao.compareDocumentPosition(certo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // A caixa ocupa o lugar da linha "Seus dados vao so...", que fica guardando o espaco.
    const linha = form.querySelector(".orc-pe > .secure") as HTMLElement;
    expect(certo.parentElement).toBe(linha.parentElement);
    expect(linha.style.visibility).toBe("hidden");
    expect(form.classList.contains("orc-form-livre")).toBe(false);
    expect(form.classList.contains("orc-form-pe")).toBe(true);
    await waitFor(() =>
      expect(form.style.getPropertyValue("--orc-form-livre")).toMatch(/^-?\d+px$/),
    );
    expect(form.style.getPropertyValue("--orc-form-extra")).toMatch(/^\d+px$/);

    // Voltou a ter pendencia: solto de novo, sem a medida.
    fireEvent.change(campo("E-mail corporativo"), { target: { value: "" } });
    await screen.findByText(RESUMO);
    expect(form.classList.contains("orc-form-livre")).toBe(true);
    expect(form.classList.contains("orc-form-pe")).toBe(false);
    await waitFor(() => expect(form.style.getPropertyValue("--orc-form-livre")).toBe(""));
    expect(form.style.getPropertyValue("--orc-form-extra")).toBe("");
    expect(linha.style.visibility).toBe("");
  });

  it("falha do envio: a caixa fica embaixo do botao e o formulario se prende pelo pe", async () => {
    semearCarrinho([copo()]);
    mockFetch({ post: () => json({ ok: false, erro: "Limite de pedidos atingido." }, 429) });
    renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    enviar();
    const falha = (await screen.findByText("Seu pedido NÃO foi enviado.")).closest(
      ".orc-aviso",
    ) as HTMLElement;
    within(falha).getByText("Limite de pedidos atingido.");
    const form = document.querySelector("form.form") as HTMLFormElement;
    const botao = screen.getByRole("button", { name: /Enviar pedido de orçamento/i });
    expect(botao.compareDocumentPosition(falha) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(form.classList.contains("orc-form-pe")).toBe(true);
    expect(form.style.getPropertyValue("--orc-form-livre")).toMatch(/^-?\d+px$/);
    // Com a falha na tela a caixa verde nao aparece junto, e a linha de baixo volta.
    expect(screen.queryByText(/Tudo certo agora/)).toBeNull();
    expect((form.querySelector(".orc-pe > .secure") as HTMLElement).style.visibility).toBe("");
    expect(form.style.getPropertyValue("--orc-form-extra")).toBe("0px");
  });
});

describe("carrinho antigo: saida de um clique", () => {
  const SLUG_113 = "squeeze-550-ml-linha-ecologico-green-fibras-colors";
  const doc113: DocCadastro = {
    slug: SLUG_113,
    cores: [{ nome: "Preto" }, { nome: "Amarelo" }],
    variacao: {
      baseNaoPreencher: false,
      acessorioNaoPreencher: false,
      coresAcessorio: [{ nome: "Green Fibras Palha" }, { nome: "Green Fibras Azul" }],
    },
    coresImpressaoMax: 6,
    temCromia: null,
    quantidadeMinima: 100,
  };
  const item113 = (over: Partial<ItemOrcamento> = {}): Partial<ItemOrcamento> => ({
    produtoSlug: SLUG_113,
    nome: "Squeeze 550 Green Fibras",
    corBase: "Amarelo",
    corAcessorio: "Green Fibras Azul",
    rotuloBase: "Garrafa",
    rotuloAcessorio: "Tampa",
    codigoSite: "113GC",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 6,
    temCromia: false,
    ...over,
  });
  // Item salvo pela PDP antiga: tampa com o nome da cor da GARRAFA.
  const antigo = item113({ corBase: "Preto", corAcessorio: "Preto" });

  it("item antigo + o mesmo produto refeito: o aviso manda remover e um clique libera o envio", async () => {
    semearCarrinho([antigo, item113()]);
    const fetchMock = mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findAllByText("Squeeze 550 Green Fibras");

    // So o item antigo e marcado, e o texto diz que o produto ja esta refeito na lista.
    const aviso = (await screen.findByText(ITEM_TRAVA)).closest(".orc-aviso") as HTMLElement;
    expect(aviso.closest(".oi")?.id).toBe("oi-0");
    within(aviso).getByText(/O mesmo produto já está na sua lista com as cores certas/);
    // Com o produto ja refeito nao ha por que mandar pra PDP de novo.
    expect(within(aviso).queryByRole("link")).toBeNull();

    preencherFormulario();
    enviar();
    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    const link = within(resumo).getByRole("link", {
      name: "Cód. 113GC (Garrafa preto · Tampa preto): as cores não batem com o cadastro atual. Remova este item da lista.",
    });
    expect(link.getAttribute("href")).toBe("#oi-0-aviso");
    expect(within(resumo).getAllByRole("listitem")).toHaveLength(1);
    expect(posts(fetchMock)).toHaveLength(0);

    // UM clique no botao do aviso remove o item antigo.
    fireEvent.click(within(aviso).getByRole("button", { name: /Remover este item/ }));
    await waitFor(() => expect(screen.queryByText(ITEM_TRAVA)).toBeNull());
    expect(screen.queryByText(RESUMO)).toBeNull();
    screen.getByText(/Tudo certo agora/);

    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    const body = corpoDoPost<{ itens: { corBase?: string; corAcessorio?: string }[] }>(fetchMock);
    expect(body.itens).toHaveLength(1);
    expect(body.itens[0].corBase).toBe("Amarelo");
    expect(body.itens[0].corAcessorio).toBe("Green Fibras Azul");
  });

  it("item antigo sozinho: o link da PDP ja remove o item (nao sobra item antigo na lista)", async () => {
    semearCarrinho([antigo]);
    mockFetch({ cadastro: [doc113] });
    renderPagina();
    await screen.findByText("Squeeze 550 Green Fibras");
    const aviso = (await screen.findByText(ITEM_TRAVA)).closest(".orc-aviso") as HTMLElement;
    within(aviso).getByText(/Se ainda quiser o produto, escolha as cores de novo/);
    fireEvent.click(within(aviso).getByRole("link", { name: "Remover e escolher as cores de novo" }));
    await screen.findByText("Seu orçamento está vazio");
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// CONTRATO DO CORPO: para as mesmas escolhas, o JSON enviado e IDENTICO (campos,
// nomes, ordem e valores). Compara o texto cru do corpo, nao o objeto.
// ---------------------------------------------------------------------------
describe("corpo do POST nao muda", () => {
  it("113GC montado pela PDP: corpo cru identico ao de producao", async () => {
    semearCarrinho([
      {
        produtoSlug: "squeeze-550-ml-linha-ecologico-green-fibras-colors",
        nome: "Squeeze 550 mL - Linha Ecológico Green Fibras Colors",
        corBase: "Amarelo",
        corAcessorio: "Green Fibras Azul",
        rotuloBase: "Garrafa",
        rotuloAcessorio: "Tampa",
        qtds: [100],
        codigoSite: "113GC",
        quantidadeMinima: 100,
        coresImpressao: [1],
        coresImpressaoMax: 6,
        temCromia: false,
      },
    ]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Squeeze 550 mL - Linha Ecológico Green Fibras Colors");
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Teste Automatizado" } });
    fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: "Teste Interno" } });
    fireEvent.change(screen.getByLabelText("E-mail corporativo"), {
      target: { value: "teste@example.invalid" },
    });
    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "11999990000" } });
    fireEvent.click(screen.getByRole("checkbox"));
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    // Corpo capturado no site publicado em 21/12/2026 (cenario A do diagnostico).
    expect(String(posts(fetchMock)[0]?.[1]?.body)).toBe(
      '{"solicitante":{"nome":"Teste Automatizado","empresa":"Teste Interno","telefone":"(11) 99999-0000","email":"teste@example.invalid"},' +
        '"itens":[{"produtoSlug":"squeeze-550-ml-linha-ecologico-green-fibras-colors","nome":"Squeeze 550 mL - Linha Ecológico Green Fibras Colors",' +
        '"cor":"Garrafa amarelo · Tampa green fibras azul","corBase":"Amarelo","corAcessorio":"Green Fibras Azul","quantidade":100,"coresImpressao":1,"cromia":false,"codigoSite":"113GC"}],' +
        '"consentimento":true,"website":"","utm":{}}',
    );
  });
});

// ---------------------------------------------------------------------------
// RASCUNHO DO FORMULARIO: nome, empresa, e-mail e WhatsApp sobrevivem a sair e
// voltar para a /orcamento na mesma aba (sessionStorage). O aceite nunca.
// ---------------------------------------------------------------------------
describe("rascunho do formulario na mesma aba", () => {
  const CHAVE = "bbbrindes:orcamento-form";
  const item: Partial<ItemOrcamento> = {
    produtoSlug: "copo-200",
    nome: "Copo 200",
    corBase: "Azul",
    qtds: [100],
    quantidadeMinima: 100,
    coresImpressao: [1],
    coresImpressaoMax: 2,
  };
  const valor = (rotulo: string) => (screen.getByLabelText(rotulo) as HTMLInputElement).value;

  it("sair e voltar mantem os 4 campos; o aceite volta DESMARCADO e nao e guardado", async () => {
    semearCarrinho([item]);
    mockFetch();
    const primeira = renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(true);

    // So os 4 campos vao para o sessionStorage (nem aceite, nem honeypot); nada no localStorage.
    const salvo = JSON.parse(window.sessionStorage.getItem(CHAVE) ?? "null") as Record<string, unknown>;
    expect(Object.keys(salvo).sort()).toEqual(["email", "empresa", "nome", "telefone"]);
    expect(window.localStorage.getItem(CHAVE)).toBeNull();

    // Sai da pagina (desmonta) e volta (monta de novo), como ir ate a PDP e voltar.
    primeira.unmount();
    renderPagina();
    await screen.findByText("Copo 200");
    await waitFor(() => expect(valor("Nome")).toBe("Fulano"));
    expect(valor("Empresa")).toBe("ACME");
    expect(valor("E-mail corporativo")).toBe("a@b.co");
    expect(valor("WhatsApp")).toBe("(11) 99999-8888");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    // Voltar com os dados nao acusa nada antes de um clique.
    expect(screen.queryByText(RESUMO)).toBeNull();
  });

  it("sem o aceite marcado de novo o envio continua travado", async () => {
    semearCarrinho([item]);
    const fetchMock = mockFetch();
    const primeira = renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    primeira.unmount();
    renderPagina();
    await screen.findByText("Copo 200");
    await waitFor(() => expect(valor("Nome")).toBe("Fulano"));
    enviar();
    const resumo = (await screen.findByText(RESUMO)).closest(".orc-resumo") as HTMLElement;
    expect(within(resumo).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Marque o aceite da Política de Privacidade.",
    ]);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("pedido enviado com sucesso apaga o rascunho", async () => {
    semearCarrinho([item]);
    const fetchMock = mockFetch();
    renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    expect(window.sessionStorage.getItem(CHAVE)).not.toBeNull();
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/orcamento/sucesso"));
    expect(window.sessionStorage.getItem(CHAVE)).toBeNull();
  });

  it("corpo do POST depois de sair e voltar e IDENTICO ao de quem nunca saiu (mesma ordem de campos)", async () => {
    const corpoCru = async (sairEVoltar: boolean) => {
      window.localStorage.clear();
      window.sessionStorage.clear();
      semearCarrinho([item]);
      const fetchMock = mockFetch();
      let tela = renderPagina();
      await screen.findByText("Copo 200");
      preencherFormulario();
      if (sairEVoltar) {
        tela.unmount();
        tela = renderPagina();
        await screen.findByText("Copo 200");
        await waitFor(() => expect(valor("Nome")).toBe("Fulano"));
        fireEvent.click(screen.getByRole("checkbox"));
      }
      enviar();
      await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
      const corpo = String(posts(fetchMock)[0]?.[1]?.body);
      tela.unmount();
      return corpo;
    };
    const direto = await corpoCru(false);
    const voltando = await corpoCru(true);
    expect(voltando).toBe(direto);
    expect(direto.startsWith('{"solicitante":{"nome":"Fulano","empresa":"ACME","telefone":"(11) 99999-8888","email":"a@b.co"},"itens":[')).toBe(true);
  });

  it("envio que falha mantem o rascunho", async () => {
    semearCarrinho([item]);
    const fetchMock = mockFetch({ post: () => json({ ok: false, erro: "Tente de novo." }, 502) });
    renderPagina();
    await screen.findByText("Copo 200");
    preencherFormulario();
    enviar();
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    await screen.findByText("Tente de novo.");
    expect(window.sessionStorage.getItem(CHAVE)).not.toBeNull();
  });
});
