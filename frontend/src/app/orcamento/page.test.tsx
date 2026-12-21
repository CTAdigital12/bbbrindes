import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

beforeEach(() => {
  window.localStorage.clear();
  push.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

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
    // Assinatura do fetch nos argumentos do mock (input, init) para o mock.calls
    // tipar certo: sem isso o vi.fn infere params [] e o acesso a calls[0][1] quebra.
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <OrcamentoPage />
      </CartProvider>,
    );

    // Os itens carregam do localStorage no efeito de montagem do CartProvider.
    await screen.findByText("Cantil 110");

    preencherFormulario();
    fireEvent.click(screen.getByRole("button", { name: /Enviar pedido de orçamento/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const init = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(init?.body ?? "")) as {
      itens: { produtoSlug: string; cromia: boolean; coresImpressao: number | null }[];
    };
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
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <OrcamentoPage />
      </CartProvider>,
    );

    await screen.findByText("Cantil 110");

    preencherFormulario();
    fireEvent.click(screen.getByRole("button", { name: /Enviar pedido de orçamento/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const init = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(init?.body ?? "")) as {
      itens: { produtoSlug: string; cor?: string; corBase?: string; corAcessorio?: string }[];
    };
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
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <OrcamentoPage />
      </CartProvider>,
    );

    await screen.findByText("Squeeze 550 Green Fibras");

    preencherFormulario();
    fireEvent.click(screen.getByRole("button", { name: /Enviar pedido de orçamento/i }));

    // Envio bloqueado: nenhum POST e a mensagem de erro aparece.
    await screen.findByText(/sem a cor da base/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
