import type { ReactNode } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { CartProvider } from "@/lib/cart";
import { CartUIProvider } from "@/lib/cart-ui";
import { CategoriasProvider } from "@/lib/categorias-context";
import type { Produto } from "@/lib/types";
import type { FotoComposta } from "@/lib/foto-composta";
import ProdutoView from "./ProdutoView";

// PDP: tampa INDEPENDENTE (paletas disjuntas), bolinha padrao x chip com nome, foto
// composta (corpo do irmao + tampa do produto) e legenda dupla.
// next/link vira um <a> simples (sem o contexto de router do Next no teste).
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: unknown }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

const STORAGE_KEY = "bbbrindes:orcamento";

function renderPdp(produto: Produto, fotoComposta?: FotoComposta) {
  return render(
    <CategoriasProvider categorias={[]}>
      <CartUIProvider>
        <CartProvider>
          <ProdutoView produto={produto} fotoComposta={fotoComposta} />
        </CartProvider>
      </CartUIProvider>
    </CategoriasProvider>,
  );
}

function lerCarrinho() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Array<Record<string, unknown>>) : [];
}

const base = (nome: string, codigo: string): Produto["cores"][number] => ({
  nome,
  codigo,
  // Cinza que o mapper injeta quando o hex do dado vem vazio (produtos "Colors"):
  // e o que hoje deixa a bolinha "gelo". FIX 2 deve pintar pela paleta oficial.
  hex: "#cbd5e1",
});

// Produto de TAMPA INDEPENDENTE (ex.: Squeeze 113GC): corpo em paleta padrao
// (02..18, sem foto, hex cinza do mapper) + tampa em Green Fibras (52/53, com foto
// e hex proprio). Codigos de base e acessorio sao DISJUNTOS.
function produtoTampaIndependente(): Produto {
  return {
    slug: "squeeze-113gc",
    nome: "Squeeze 113GC",
    categoria: "squeezes",
    descricao: "Squeeze composto",
    material: "PEAD",
    aplicacoes: [],
    cores: [base("Preto", "02"), base("Branco", "03"), base("Amarelo", "04")],
    variacao: {
      base: {
        rotulo: "Garrafa",
        naoPreencher: false,
        cores: [base("Preto", "02"), base("Branco", "03"), base("Amarelo", "04")],
      },
      acessorio: {
        rotulo: "Tampa",
        naoPreencher: false,
        cores: [
          { nome: "Green Fibras Palha", codigo: "52", hex: "#d9c28b", imagem: "https://cdn/palha.webp" },
          { nome: "Green Fibras Lilás", codigo: "53", hex: "#a98fb0", imagem: "https://cdn/lilas.webp" },
        ],
      },
      combinacoes: [],
    },
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: [],
  };
}

// Produto ESPELHO (ex.: 142G/305GC em prod): corpo e tampa na MESMA paleta Green
// Fibras (50/51). Codigos se sobrepoem => tampa espelha a garrafa (sem mudanca).
function produtoEspelho(): Produto {
  const cores = [
    { nome: "Green Fibras Madeira", codigo: "50", hex: "#b48a5a", imagem: "https://cdn/madeira.webp" },
    { nome: "Green Fibras Coco", codigo: "51", hex: "#7a5235", imagem: "https://cdn/coco.webp" },
  ];
  return {
    slug: "copo-142g",
    nome: "Copo 142G",
    categoria: "copos",
    descricao: "Copo composto espelho",
    material: "Green Fibras",
    aplicacoes: [],
    cores,
    variacao: {
      base: { rotulo: "Copo", naoPreencher: false, cores },
      acessorio: { rotulo: "Tampa", naoPreencher: false, cores: cores.map((c) => ({ ...c })) },
      combinacoes: [],
    },
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: [],
  };
}

beforeEach(() => {
  window.localStorage.clear();
});
// vitest.config nao liga globals, entao o auto-cleanup do testing-library nao roda:
// desmonta a arvore entre os testes (senao varias PDPs ficam montadas e as queries
// acham botoes duplicados / o localStorage recebe o item da PDP errada).
afterEach(() => cleanup());

describe("PDP tampa independente (paletas disjuntas)", () => {
  it("renderiza DOIS seletores independentes: garrafa e tampa, os dois em bolinhas", () => {
    renderPdp(produtoTampaIndependente());
    // Seletor da garrafa: uma opcao por cor padrao (base sem foto).
    expect(screen.getByRole("button", { name: "Preto" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Branco" })).toBeTruthy();
    // Seletor da tampa: bolinhas das PROPRIAS cores de tampa (Green Fibras), nao o
    // espelho da garrafa.
    expect(screen.getByRole("button", { name: "Green Fibras Palha" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Lilás" })).toBeTruthy();
    // Comeca na 1a garrafa e na 1a tampa (cada uma da sua paleta), distintas.
    expect(screen.getByRole("button", { name: "Preto", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: true })).toBeTruthy();
  });

  it("FIX 2: a bolinha da garrafa usa a cor OFICIAL da paleta, nao o cinza do mapper", () => {
    renderPdp(produtoTampaIndependente());
    const pretoBtn = screen.getByRole("button", { name: "Preto" });
    const estilo = pretoBtn.getAttribute("style") ?? "";
    // Preto (codigo 02) = #1f1f1f (aceita hex ou rgb na serializacao do jsdom).
    expect(estilo).toMatch(/#1f1f1f|rgb\(\s*31\s*,\s*31\s*,\s*31\s*\)/i);
    // E NUNCA o cinza placeholder (#cbd5e1 / rgb(203,213,225)).
    expect(estilo).not.toMatch(/#cbd5e1|rgb\(\s*203\s*,\s*213\s*,\s*225\s*\)/i);
  });

  it("clicar na FOTO da tampa na galeria seleciona essa cor de tampa, sem mexer na garrafa", () => {
    renderPdp(produtoTampaIndependente());
    // A 2a miniatura e a foto da 2a cor de tampa (Lilás); a 1a cor (Palha) ja vem
    // selecionada. Clicar na foto deve passar a tampa para Lilás.
    fireEvent.click(screen.getByRole("button", { name: "Imagem 2" }));
    expect(screen.getByRole("button", { name: "Green Fibras Lilás", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: false })).toBeTruthy();
    // A garrafa NAO muda ao escolher a tampa pela foto.
    expect(screen.getByRole("button", { name: "Preto", pressed: true })).toBeTruthy();
  });

  it("garrafa e tampa sao independentes: trocar a garrafa nao mexe na tampa", () => {
    renderPdp(produtoTampaIndependente());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    expect(screen.getByRole("button", { name: "Branco", pressed: true })).toBeTruthy();
    // Tampa continua na cor escolhida (Palha), nao espelha a garrafa.
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: true })).toBeTruthy();
  });

  it("adiciona ao orcamento com corBase (garrafa) e corAcessorio (tampa) preenchidos e DISTINTOS", async () => {
    renderPdp(produtoTampaIndependente());
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it.corBase).toBe("Preto");
    expect(it.corAcessorio).toBe("Green Fibras Palha");
    expect(it.corBase).not.toBe(it.corAcessorio);
    expect(it.rotuloBase).toBe("Garrafa");
    expect(it.rotuloAcessorio).toBe("Tampa");
  });
});

describe("PDP produto ESPELHO (paletas iguais) nao regride", () => {
  it("mantem UM seletor de tampa espelho e a tampa acompanha a garrafa", () => {
    renderPdp(produtoEspelho());
    // Com paleta igual, a garrafa (bolinha, nome exato) comeca em Madeira...
    expect(screen.getByRole("button", { name: "Green Fibras Madeira", pressed: true })).toBeTruthy();
    // ...e a tampa ESPELHA: unica opcao, marcada com "(igual a ...)" e ja selecionada.
    const tampaInicial = screen.getByRole("button", { name: /\(igual/ });
    expect(tampaInicial.getAttribute("aria-pressed")).toBe("true");
    expect(tampaInicial.getAttribute("aria-label")).toMatch(/Green Fibras Madeira/);
    // Trocar a garrafa para Coco leva a tampa junto (espelho recalcula para Coco).
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Coco" }));
    expect(screen.getByRole("button", { name: "Green Fibras Coco", pressed: true })).toBeTruthy();
    const tampaApos = screen.getByRole("button", { name: /\(igual/ });
    expect(tampaApos.getAttribute("aria-pressed")).toBe("true");
    expect(tampaApos.getAttribute("aria-label")).toMatch(/Green Fibras Coco/);
  });

  it("no espelho o item leva corBase == corAcessorio (tampa acompanha a garrafa)", async () => {
    renderPdp(produtoEspelho());
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it.corBase).toBe("Green Fibras Madeira");
    expect(it.corAcessorio).toBe("Green Fibras Madeira");
  });
});

// ---------------------------------------------------------------------------
// BOLINHA PADRAO x chip com nome
// ---------------------------------------------------------------------------

// Produto SIMPLES (sem acessorio) cujas cores NAO tem foto: antes saia tudo em chip
// com nome; agora quem tem hex conhecido vira a bolinha padrao.
function produtoSimplesSemFoto(cores: Produto["cores"]): Produto {
  return {
    slug: "estojo-451",
    nome: "Estojo 451",
    categoria: "estojos",
    descricao: "Produto simples",
    material: "PS",
    aplicacoes: [],
    cores,
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    quantidadeMinima: 100,
    imagens: ["https://cdn/estojo.webp"],
  };
}

describe("bolinha padrao x chip com nome", () => {
  it("cor sem foto e com hex conhecido vira bolinha: sem texto, nome no title e no aria-label", () => {
    const { container } = renderPdp(
      produtoSimplesSemFoto([
        base("Preto", "02"), // hex vazio no dado, cor pelo codigo
        base("Vermelho", "13"),
        { nome: "Turquesa", hex: "#40e0d0" }, // sem codigo, hex proprio
      ]),
    );
    const bolinhas = Array.from(container.querySelectorAll(".colors button"));
    expect(bolinhas.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Preto",
      "Vermelho",
      "Turquesa",
    ]);
    for (const b of bolinhas) {
      expect(b.textContent).toBe("");
      expect(b.getAttribute("title")).toBe(b.getAttribute("aria-label"));
    }
    expect(bolinhas[1].getAttribute("style")).toMatch(/#cf2029|rgb\(\s*207\s*,\s*32\s*,\s*41\s*\)/i);
    expect(bolinhas[2].getAttribute("style")).toMatch(/#40e0d0|rgb\(\s*64\s*,\s*224\s*,\s*208\s*\)/i);
    // Nenhum chip com nome: todas as cores tem hex.
    expect(container.querySelectorAll("button.chip[aria-pressed]")).toHaveLength(0);
    // O nome aparece no rotulo do seletor ao selecionar.
    fireEvent.click(screen.getByRole("button", { name: "Vermelho" }));
    expect(container.querySelector(".lbl .cn")?.textContent).toBe("Cor: Vermelho");
    expect(screen.getByRole("button", { name: "Vermelho", pressed: true })).toBeTruthy();
  });

  it("chip com nome e so o ultimo recurso: cor sem foto E sem hex nenhum", () => {
    const { container } = renderPdp(
      produtoSimplesSemFoto([
        base("Preto", "02"),
        // Cromia digital: codigo 01 (fora da paleta) e so o cinza do mapper.
        { nome: "cromia digital", codigo: "01", hex: "#cbd5e1" },
        // Texto "null" gravado no cadastro no lugar do hex.
        { nome: "Especial", hex: "null" },
      ]),
    );
    expect(
      Array.from(container.querySelectorAll(".colors button")).map((b) =>
        b.getAttribute("aria-label"),
      ),
    ).toEqual(["Preto"]);
    const chips = Array.from(container.querySelectorAll("button.chip[aria-pressed]"));
    expect(chips.map((c) => c.textContent)).toEqual(["cromia digital", "Especial"]);
    // O chip continua selecionavel e leva o NOME pro item.
    fireEvent.click(screen.getByRole("button", { name: "cromia digital" }));
    expect(screen.getByRole("button", { name: "cromia digital", pressed: true })).toBeTruthy();
  });

  it("cor COM foto e sem hex conhecido continua bolinha (como sempre foi)", () => {
    const { container } = renderPdp(
      produtoSimplesSemFoto([
        { nome: "cromia digital", codigo: "01", hex: "#cbd5e1", imagem: "https://cdn/cromia.webp" },
      ]),
    );
    expect(container.querySelectorAll(".colors button")).toHaveLength(1);
    expect(container.querySelectorAll("button.chip[aria-pressed]")).toHaveLength(0);
  });

  it("produto simples: o item do orcamento leva o NOME da cor escolhida e nenhuma cor de acessorio", async () => {
    renderPdp(produtoSimplesSemFoto([base("Preto", "02"), base("Vermelho", "13")]));
    fireEvent.click(screen.getByRole("button", { name: "Vermelho" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it.corBase).toBe("Vermelho");
    expect(it.corAcessorio).toBeUndefined();
    expect(it.imagem).toBe("https://cdn/estojo.webp");
  });

  it("tampa independente sem foto (ex.: 441GC): as cores de tampa viram bolinhas, nao chips", () => {
    const p = produtoTampaIndependente();
    p.variacao!.acessorio.cores = p.variacao!.acessorio.cores.map((c) => ({
      ...c,
      imagem: undefined,
    }));
    const { container } = renderPdp(p);
    expect(container.querySelectorAll(".colors")).toHaveLength(2);
    expect(container.querySelectorAll("button.chip[aria-pressed]")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Green Fibras Lilás" }).getAttribute("style")).toMatch(
      /#a98fb0|rgb\(\s*169\s*,\s*143\s*,\s*176\s*\)/i,
    );
  });
});

// ---------------------------------------------------------------------------
// FOTO COMPOSTA (corpo do irmao + tampa do produto) e LEGENDA DUPLA
// ---------------------------------------------------------------------------

// Recorte que o build entrega pra PDP (lib/foto-composta.ts): as duas fotos de tampa
// medidas e foto de corpo (do irmao) so pra Preto e Branco. Amarelo fica sem corpo.
function composta(): FotoComposta {
  return {
    proporcao: [208, 591],
    contorno: [
      [16, 19],
      [50, 20.6],
      [84, 19],
    ],
    tampas: ["https://cdn/palha.webp", "https://cdn/lilas.webp"],
    corpos: {
      Preto: { src: "https://cdn/irmao-preto.webp", ret: [0, -1, 100, 101] },
      Branco: { src: "https://cdn/irmao-branco.webp", ret: [-0.5, -1.5, 100.5, 101.5] },
    },
  };
}

const srcDe = (sel: string) => document.querySelector(sel)?.getAttribute("src") ?? null;
// Uma linha da legenda = rotulo + cor (+ o selo de aviso), na ordem em que aparecem.
const legenda = () =>
  Array.from(document.querySelectorAll(".corcap .ln")).map((l) =>
    Array.from(l.querySelectorAll(".k, .v, .fora"))
      .map((e) => e.textContent ?? "")
      .join(" "),
  );

describe("PDP foto composta (so com a tabela do produto E as duas fotos)", () => {
  it("abre composta: corpo do irmao na cor da garrafa + foto da tampa escolhida", () => {
    renderPdp(produtoTampaIndependente(), composta());
    expect(document.querySelector("#mcomp")).toBeTruthy();
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-preto.webp");
    // A foto da tampa segue sendo o #mimg (a "dona" do slide).
    expect(srcDe("#mimg")).toBe("https://cdn/palha.webp");
  });

  it("trocar a GARRAFA troca so a camada do corpo; trocar a TAMPA troca so a camada da tampa", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-branco.webp");
    expect(srcDe("#mimg")).toBe("https://cdn/palha.webp");
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Lilás" }));
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-branco.webp");
    expect(srcDe("#mimg")).toBe("https://cdn/lilas.webp");
  });

  it("a miniatura continua trocando a cor da tampa, e a garrafa composta acompanha", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    fireEvent.click(screen.getByRole("button", { name: "Imagem 2" }));
    expect(screen.getByRole("button", { name: "Green Fibras Lilás", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Branco", pressed: true })).toBeTruthy();
    expect(srcDe("#mimg")).toBe("https://cdn/lilas.webp");
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-branco.webp");
  });

  it("sem foto de CORPO pra cor da garrafa: cai na foto normal da tampa", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Amarelo" }));
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(srcDe("#mimg")).toBe("https://cdn/palha.webp");
    // Voltar pra uma cor com corpo religa a composicao.
    fireEvent.click(screen.getByRole("button", { name: "Preto" }));
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-preto.webp");
  });

  it("sem foto de TAMPA medida no slide: cai na foto normal", () => {
    const fc = composta();
    fc.tampas = ["https://cdn/palha.webp"]; // a foto da Lilás foi trocada no admin
    renderPdp(produtoTampaIndependente(), fc);
    expect(document.querySelector("#mcomp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Lilás" }));
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(srcDe("#mimg")).toBe("https://cdn/lilas.webp");
  });

  it("foto de corpo que nao carrega: desliga a composicao so daquela cor", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.error(document.querySelector("#mcomp img.corpo")!);
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(srcDe("#mimg")).toBe("https://cdn/palha.webp");
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-branco.webp");
  });

  it("produto SEM a tabela (os outros 17 de tampa independente) nunca compoe", () => {
    renderPdp(produtoTampaIndependente());
    expect(document.querySelector("#mcomp")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(srcDe("#mimg")).toBe("https://cdn/palha.webp");
  });

  it("produto ESPELHO nunca compoe, mesmo se receber uma tabela por engano", () => {
    const fc = composta();
    fc.tampas = ["https://cdn/madeira.webp", "https://cdn/coco.webp"];
    fc.corpos = { "Green Fibras Madeira": { src: "https://cdn/x.webp", ret: [0, 0, 100, 100] } };
    renderPdp(produtoEspelho(), fc);
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(srcDe("#mimg")).toBe("https://cdn/madeira.webp");
  });

  it("o item do orcamento e IDENTICO com e sem foto composta (mesmos campos e nomes de cor)", async () => {
    // Sem composta.
    renderPdp(produtoTampaIndependente());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Lilás" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const semComposta = lerCarrinho()[0];
    cleanup();
    window.localStorage.clear();

    // Com composta, mesma escolha.
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Lilás" }));
    expect(document.querySelector("#mcomp")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const comComposta = lerCarrinho()[0];

    expect(comComposta).toEqual(semComposta);
    // Contrato do robo do CRM: nomes EXATOS das cores, rotulos e a foto do item (a
    // foto da tampa do proprio produto, nunca a do irmao).
    expect(comComposta).toMatchObject({
      produtoSlug: "squeeze-113gc",
      nome: "Squeeze 113GC",
      corBase: "Branco",
      corAcessorio: "Green Fibras Lilás",
      rotuloBase: "Garrafa",
      rotuloAcessorio: "Tampa",
      qtds: [100],
      quantidadeMinima: 100,
      imagem: "https://cdn/lilas.webp",
    });
  });
});

describe("PDP legenda dupla (tampa independente)", () => {
  it("com foto composta: as duas cores, sem aviso", () => {
    renderPdp(produtoTampaIndependente(), composta());
    expect(legenda()).toEqual(["Garrafa Preto", "Tampa Green Fibras Palha"]);
    expect(document.querySelector(".corcap .nota")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Branco" }));
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Lilás" }));
    expect(legenda()).toEqual(["Garrafa Branco", "Tampa Green Fibras Lilás"]);
  });

  it("sem foto composta: avisa que a cor da garrafa nao aparece na foto", () => {
    renderPdp(produtoTampaIndependente());
    expect(legenda()).toEqual(["Garrafa Preto não aparece na foto", "Tampa Green Fibras Palha"]);
    expect(document.querySelector(".corcap .nota")?.textContent).toMatch(/Foto ilustrativa/);
  });

  it("composta sem corpo pra cor escolhida: o aviso volta so pra garrafa", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Amarelo" }));
    expect(legenda()).toEqual(["Garrafa Amarelo não aparece na foto", "Tampa Green Fibras Palha"]);
  });

  it("seta do carrossel pra foto de OUTRA tampa: a garrafa segue composta e o aviso vai pra tampa", () => {
    renderPdp(produtoTampaIndependente(), composta());
    fireEvent.click(screen.getByRole("button", { name: "Próxima imagem" }));
    // A selecao nao muda (a seta so navega), mas a foto agora e a da tampa Lilás.
    expect(screen.getByRole("button", { name: "Green Fibras Palha", pressed: true })).toBeTruthy();
    expect(srcDe("#mimg")).toBe("https://cdn/lilas.webp");
    expect(srcDe("#mcomp img.corpo")).toBe("https://cdn/irmao-preto.webp");
    expect(legenda()).toEqual(["Garrafa Preto", "Tampa Green Fibras Palha não aparece na foto"]);
  });

  it("tampa sem foto (ex.: 143): a foto mostra a base e o aviso fica na tampa", () => {
    const p = produtoTampaIndependente();
    p.cores = p.cores.map((c) => ({ ...c, imagem: `https://cdn/base-${c.codigo}.webp` }));
    p.variacao!.base.cores = p.cores;
    p.variacao!.acessorio.cores = p.variacao!.acessorio.cores.map((c) => ({
      ...c,
      imagem: undefined,
    }));
    renderPdp(p);
    expect(legenda()).toEqual(["Garrafa Preto", "Tampa Green Fibras Palha não aparece na foto"]);
  });

  it("produto espelho e produto simples seguem com a legenda simples de antes", () => {
    renderPdp(produtoEspelho());
    expect(document.querySelector(".corcap.duo")).toBeNull();
    expect(document.querySelector(".corcap")?.textContent).toBe("CopoGreen Fibras Madeira");
    cleanup();
    renderPdp(produtoSimplesSemFoto([base("Preto", "02")]));
    expect(document.querySelector(".corcap")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// TODAS AS CORES DO CADASTRO (decisao de 21/12): cor sem foto e opcao de cor, sem
// imagem. A foto do palco e sempre real; a legenda avisa quando ela nao e da cor.
// ---------------------------------------------------------------------------

// Produto SIMPLES com foto em SO UMA cor, no fim da lista (ex.: linha Green
// Plasticaria 8xx: 11 cores no cadastro, 1 foto). A galeria tem 1 foto sem cor.
function produtoUmaFoto(): Produto {
  const p = produtoSimplesSemFoto([
    { nome: "Green Plasticaria Alaranjado", codigo: "70", hex: "#e8742c" },
    { nome: "Green Plasticaria Verde", codigo: "72", hex: "#3f9b4b" },
    { nome: "Green Plasticaria Rosa", codigo: "75", hex: "#d96aa0", imagem: "https://cdn/rosa.webp" },
  ]);
  p.slug = "porta-copos-802";
  p.nome = "Porta-copos 802";
  p.imagens = ["https://cdn/mockup.webp"];
  return p;
}

const textoLegenda = () => document.querySelector(".corcap")?.textContent ?? null;
const selos = () =>
  Array.from(document.querySelectorAll(".corcap .fora")).map((e) => e.textContent ?? "");
const nota = () => document.querySelector(".corcap .nota")?.textContent ?? null;
const NOTA = "Foto ilustrativa. O pedido segue com as cores escolhidas.";
const opcoes = (container: HTMLElement, indice = 0) =>
  Array.from(container.querySelectorAll(".colors")[indice]?.querySelectorAll("button") ?? []).map(
    (b) => b.getAttribute("aria-label"),
  );

describe("PDP mostra TODAS as cores do cadastro (produto simples)", () => {
  it("lista todas as cores na ordem do cadastro, com e sem foto, e abre na 1a COM foto", () => {
    const { container } = renderPdp(produtoUmaFoto());
    expect(opcoes(container)).toEqual([
      "Green Plasticaria Alaranjado",
      "Green Plasticaria Verde",
      "Green Plasticaria Rosa",
    ]);
    expect(container.querySelector(".lbl")?.textContent).toBe("Cor: Green Plasticaria Rosa3 cores");
    // Abre com foto e cor coerentes: a cor que tem foto, na foto dela, legenda de sempre.
    expect(screen.getByRole("button", { name: "Green Plasticaria Rosa", pressed: true })).toBeTruthy();
    expect(srcDe("#mimg")).toBe("https://cdn/rosa.webp");
    expect(textoLegenda()).toBe("CorGreen Plasticaria Rosa");
    expect(document.querySelector(".corcap")?.className).toBe("corcap");
  });

  it("acessibilidade: nome da cor no title e no aria-label, aria-pressed so na escolhida", () => {
    const { container } = renderPdp(produtoUmaFoto());
    const botoes = Array.from(container.querySelectorAll(".colors button"));
    expect(botoes).toHaveLength(3);
    for (const b of botoes) {
      expect(b.getAttribute("aria-label")).toBeTruthy();
      expect(b.getAttribute("title")).toBe(b.getAttribute("aria-label"));
    }
    expect(botoes.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Verde" }));
    expect(botoes.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true", "false"]);
  });

  it("escolher cor SEM foto: rotulo e legenda mudam, a foto real fica e a legenda avisa", () => {
    const { container } = renderPdp(produtoUmaFoto());
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Verde" }));
    expect(screen.getByRole("button", { name: "Green Plasticaria Verde", pressed: true })).toBeTruthy();
    expect(container.querySelector(".lbl .cn")?.textContent).toBe("Cor: Green Plasticaria Verde");
    // A foto na tela continua sendo a foto REAL da cor Rosa (nada montado).
    expect(srcDe("#mimg")).toBe("https://cdn/rosa.webp");
    expect(document.querySelector("#mcomp")).toBeNull();
    expect(document.querySelector(".corcap .v")?.textContent).toBe("Green Plasticaria Verde");
    expect(selos()).toEqual(["não aparece na foto"]);
    expect(nota()).toBe(NOTA);
    // Voltar pra cor COM foto: vai pra foto dela e o aviso some.
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Rosa" }));
    expect(srcDe("#mimg")).toBe("https://cdn/rosa.webp");
    expect(textoLegenda()).toBe("CorGreen Plasticaria Rosa");
    expect(selos()).toEqual([]);
    expect(nota()).toBeNull();
  });

  it("cor sem foto + foto de galeria sem cor vinculada: fica a nota, sem afirmar o que a foto mostra", () => {
    renderPdp(produtoUmaFoto());
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Verde" }));
    fireEvent.click(screen.getByRole("button", { name: "Próxima imagem" }));
    expect(srcDe("#mimg")).toBe("https://cdn/mockup.webp");
    expect(selos()).toEqual([]);
    expect(nota()).toBe(NOTA);
  });

  it("cor sem foto em slide de medidas: sem selo e sem nota (o slide ja tem selo proprio)", () => {
    const p = produtoUmaFoto();
    p.imagemDimensoes = "https://cdn/medidas.webp";
    renderPdp(p);
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Verde" }));
    expect(nota()).toBe(NOTA);
    // Miniatura do slide de medidas (fotos: rosa e mockup; depois as medidas).
    fireEvent.click(screen.getByRole("button", { name: "Medidas (slide 3)" }));
    expect(srcDe("#mimg")).toBe("https://cdn/medidas.webp");
    expect(document.querySelector(".corcap .v")?.textContent).toBe("Green Plasticaria Verde");
    expect(selos()).toEqual([]);
    expect(nota()).toBeNull();
  });

  it("o item do orcamento leva o NOME da cor sem foto, os mesmos campos e a foto real da galeria", async () => {
    renderPdp(produtoUmaFoto());
    fireEvent.click(screen.getByRole("button", { name: "Green Plasticaria Verde" }));
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    const it = lerCarrinho()[0];
    expect(it).toEqual({
      produtoSlug: "porta-copos-802",
      nome: "Porta-copos 802",
      corBase: "Green Plasticaria Verde",
      qtds: [100],
      quantidadeMinima: 100,
      coresImpressao: [0],
      coresImpressaoMax: 0,
      temCromia: false,
      imagem: "https://cdn/mockup.webp",
    });
    // Nada de campo novo nem de cor de acessorio em produto simples.
    expect(it.corAcessorio).toBeUndefined();
    expect(it.cor).toBeUndefined();
  });

  it("NENHUMA cor com foto (ex.: 451): a legenda mostra a cor escolhida e a nota, sem selo", () => {
    renderPdp(produtoSimplesSemFoto([base("Preto", "02"), base("Vermelho", "13")]));
    expect(textoLegenda()).toBe(`CorPreto${NOTA}`);
    expect(selos()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Vermelho" }));
    expect(document.querySelector(".corcap .v")?.textContent).toBe("Vermelho");
    expect(srcDe("#mimg")).toBe("https://cdn/estojo.webp");
    expect(selos()).toEqual([]);
    expect(nota()).toBe(NOTA);
  });

  it("TODAS as cores com foto (ex.: 135): nada muda, nem navegando o carrossel pelas setas", () => {
    const { container } = renderPdp(
      produtoSimplesSemFoto([
        { nome: "Azul Cristal", codigo: "30", hex: "#2a6fdb", imagem: "https://cdn/azul.webp" },
        { nome: "Verde Cristal", codigo: "31", hex: "#3f9b4b", imagem: "https://cdn/verde.webp" },
      ]),
    );
    expect(opcoes(container)).toEqual(["Azul Cristal", "Verde Cristal"]);
    expect(textoLegenda()).toBe("CorAzul Cristal");
    fireEvent.click(screen.getByRole("button", { name: "Verde Cristal" }));
    expect(srcDe("#mimg")).toBe("https://cdn/verde.webp");
    expect(textoLegenda()).toBe("CorVerde Cristal");
    // Seta leva pra foto da galeria: a legenda segue a de sempre, sem aviso.
    fireEvent.click(screen.getByRole("button", { name: "Próxima imagem" }));
    expect(srcDe("#mimg")).toBe("https://cdn/estojo.webp");
    expect(textoLegenda()).toBe("CorVerde Cristal");
    expect(document.querySelector(".corcap")?.className).toBe("corcap");
  });

  it("base 'nao preencher' (cor unica) continua SEM seletor, mesmo com cores sem foto", () => {
    const p = produtoUmaFoto();
    p.variacao = {
      base: { naoPreencher: true, cores: p.cores },
      acessorio: { naoPreencher: true, cores: [] },
    };
    const { container } = renderPdp(p);
    expect(container.querySelectorAll(".colors")).toHaveLength(0);
    expect(container.querySelectorAll("button.chip[aria-pressed]")).toHaveLength(0);
    // Legenda de sempre (a cor com foto), sem aviso.
    expect(textoLegenda()).toBe("CorGreen Plasticaria Rosa");
  });
});

describe("PDP mostra TODAS as cores do cadastro (tampa independente e espelho)", () => {
  // Caneca com cor interna (ex.: 251): corpo com foto em so UMA cor e cor interna com
  // foto em so UMA. Paletas disjuntas (30/34 x 02/10/12).
  function produtoCaneca(): Produto {
    const corpo = [
      { nome: "Azul Cristal", codigo: "30", hex: "#2a6fdb" },
      { nome: "Cristal", codigo: "34", hex: "#f2f2f2", imagem: "https://cdn/cristal.webp" },
    ];
    return {
      ...produtoTampaIndependente(),
      slug: "caneca-251",
      nome: "Caneca 251",
      cores: corpo,
      variacao: {
        base: { rotulo: "Caneca", naoPreencher: false, cores: corpo },
        acessorio: {
          rotulo: "Cor interna",
          naoPreencher: false,
          cores: [
            { nome: "Preto", codigo: "02", hex: "#1f1f1f" },
            { nome: "Lilás", codigo: "10", hex: "#a98fb0", imagem: "https://cdn/lilas.webp" },
            { nome: "Verde", codigo: "12", hex: "#3f9b4b" },
          ],
        },
        combinacoes: [],
      },
      imagens: ["https://cdn/galeria.webp"],
    };
  }

  it("os dois seletores listam todas as cores do cadastro e abrem na 1a COM foto de cada um", () => {
    const { container } = renderPdp(produtoCaneca());
    expect(opcoes(container, 0)).toEqual(["Azul Cristal", "Cristal"]);
    expect(opcoes(container, 1)).toEqual(["Preto", "Lilás", "Verde"]);
    expect(screen.getByRole("button", { name: "Cristal", pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lilás", pressed: true })).toBeTruthy();
    // Abre na foto do corpo (a cor de corpo com foto), como sempre.
    expect(srcDe("#mimg")).toBe("https://cdn/cristal.webp");
  });

  it("escolher cor interna SEM foto: a foto fica, a legenda dupla avisa e o item leva o nome", async () => {
    renderPdp(produtoCaneca());
    fireEvent.click(screen.getByRole("button", { name: "Preto" }));
    expect(screen.getByRole("button", { name: "Preto", pressed: true })).toBeTruthy();
    expect(srcDe("#mimg")).toBe("https://cdn/cristal.webp");
    expect(legenda()).toEqual(["Caneca Cristal", "Cor interna Preto não aparece na foto"]);
    expect(nota()).toBe(NOTA);
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    expect(lerCarrinho()[0]).toMatchObject({
      corBase: "Cristal",
      corAcessorio: "Preto",
      rotuloBase: "Caneca",
      rotuloAcessorio: "Cor interna",
      // Sem foto da cor interna: cai na foto real do corpo escolhido.
      imagem: "https://cdn/cristal.webp",
    });
  });

  it("escolher cor do corpo SEM foto: a foto fica, o aviso vai pro corpo e o item leva o nome", async () => {
    renderPdp(produtoCaneca());
    fireEvent.click(screen.getByRole("button", { name: "Lilás" })); // vai pra foto da cor interna
    fireEvent.click(screen.getByRole("button", { name: "Azul Cristal" }));
    expect(srcDe("#mimg")).toBe("https://cdn/lilas.webp");
    expect(legenda()).toEqual(["Caneca Azul Cristal não aparece na foto", "Cor interna Lilás"]);
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    expect(lerCarrinho()[0]).toMatchObject({ corBase: "Azul Cristal", corAcessorio: "Lilás" });
  });

  it("ESPELHO com cor sem foto: a tampa segue a garrafa e o item leva a mesma cor nos dois", async () => {
    const p = produtoEspelho();
    p.cores = [...p.cores, { nome: "Green Fibras Palha", codigo: "52", hex: "#d9c28b" }];
    p.variacao!.base.cores = p.cores;
    p.variacao!.acessorio.cores = p.cores.map((c) => ({ ...c }));
    const { container } = renderPdp(p);
    expect(opcoes(container, 0)).toEqual([
      "Green Fibras Madeira",
      "Green Fibras Coco",
      "Green Fibras Palha",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Green Fibras Palha" }));
    // Caminho espelho inalterado: a unica opcao de tampa e a cor da garrafa.
    const tampa = screen.getByRole("button", { name: /\(igual/ });
    expect(tampa.getAttribute("aria-label")).toMatch(/Green Fibras Palha/);
    expect(srcDe("#mimg")).toBe("https://cdn/madeira.webp");
    expect(selos()).toEqual(["não aparece na foto"]);
    expect(nota()).toBe(NOTA);
    fireEvent.click(screen.getAllByRole("button", { name: /Adicionar ao orçamento/ })[0]);
    await waitFor(() => expect(lerCarrinho()).toHaveLength(1));
    expect(lerCarrinho()[0]).toMatchObject({
      corBase: "Green Fibras Palha",
      corAcessorio: "Green Fibras Palha",
    });
  });
});
