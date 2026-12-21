import { describe, it, expect, afterEach, vi } from "vitest";
import { HEX_PLACEHOLDER, PALETA_HEX, hexConhecido, hexPorCodigo } from "./paleta";
import { getProdutoBySlug } from "./produtos";

// Paleta do site: hex por CODIGO de cor. Os produtos "Colors" cadastram a cor so
// pelo codigo e deixam o hex vazio; este mapa da a cor certa pra bolinha.
describe("hexPorCodigo (paleta do site)", () => {
  it("devolve o hex dos codigos padrao (02..18)", () => {
    expect(hexPorCodigo("02")).toBe("#1f1f1f"); // Preto
    expect(hexPorCodigo("07")).toBe("#e9dcc3"); // Creme
    expect(hexPorCodigo("11")).toBe("#1f4aa8"); // Azul Royal
    expect(hexPorCodigo("18")).toBe("#ff6a1f"); // Alaranjado Neon
  });

  it("cobre tambem Cristal (30..38), Green Fibras (50..57) e Green Plasticaria (70..80)", () => {
    expect(hexPorCodigo("30")).toBe("#8fb8e6"); // Azul Cristal
    expect(hexPorCodigo("38")).toBe("#ffb07a"); // Alaranjado Neon Cristal
    expect(hexPorCodigo("50")).toBe("#b48a5a"); // Green Fibras Madeira
    expect(hexPorCodigo("55")).toBe("#6f8f5a"); // Green Fibras Verde
    expect(hexPorCodigo("70")).toBe("#e07a3c"); // Green Plasticaria Alaranjado
    expect(hexPorCodigo("80")).toBe("#8a8f72"); // Green Plasticaria Mix
    // 45 dos 46 codigos do cadastro: 17 padrao + 9 Cristal + 8 Green Fibras + 11
    // Green Plasticaria. So o 01 (cromia digital) fica de fora.
    expect(Object.keys(PALETA_HEX)).toHaveLength(45);
  });

  it("todo valor do mapa e um hex #rrggbb em minusculas", () => {
    for (const hex of Object.values(PALETA_HEX)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("normaliza codigo de 1 digito para 2 (02 == 2)", () => {
    expect(hexPorCodigo("2")).toBe("#1f1f1f");
    expect(hexPorCodigo(" 02 ")).toBe("#1f1f1f");
  });

  it("devolve undefined para codigo sem hex no cadastro ou desconhecido", () => {
    expect(hexPorCodigo("01")).toBeUndefined(); // cromia digital: nao e uma cor
    expect(hexPorCodigo("99")).toBeUndefined();
    expect(hexPorCodigo(undefined)).toBeUndefined();
    expect(hexPorCodigo("")).toBeUndefined();
  });
});

// hexConhecido decide entre bolinha (tem cor) e chip com nome (ultimo recurso).
describe("hexConhecido (bolinha x chip)", () => {
  it("o codigo manda, mesmo com hex vazio ou com o cinza do mapper", () => {
    expect(hexConhecido({ codigo: "13", hex: "" })).toBe("#cf2029");
    expect(hexConhecido({ codigo: "13", hex: HEX_PLACEHOLDER })).toBe("#cf2029");
    // O hex do mapa vence o hex proprio divergente (fonte unica no site).
    expect(hexConhecido({ codigo: "02", hex: "#111827" })).toBe("#1f1f1f");
  });

  it("sem codigo no mapa, vale o hex proprio quando e um hex de verdade", () => {
    expect(hexConhecido({ hex: "#AABBCC" })).toBe("#AABBCC");
    expect(hexConhecido({ codigo: "99", hex: "#abc" })).toBe("#abc");
  });

  it("devolve undefined quando nao ha cor nenhuma", () => {
    expect(hexConhecido(undefined)).toBeUndefined();
    expect(hexConhecido({})).toBeUndefined();
    expect(hexConhecido({ codigo: "01", hex: "" })).toBeUndefined();
    // Texto "null" gravado no cadastro (cromia digital de 3 produtos) nao e cor.
    expect(hexConhecido({ codigo: "01", hex: "null" })).toBeUndefined();
    // O cinza de preenchimento do mapper nao e a cor do produto.
    expect(hexConhecido({ codigo: "01", hex: HEX_PLACEHOLDER })).toBeUndefined();
    expect(hexConhecido({ hex: "vermelho" })).toBeUndefined();
  });
});

// O placeholder e gravado pelo mapper (lib/produtos.ts). Se alguem trocar o cinza
// la, este teste acusa que a constante daqui ficou pra tras.
describe("HEX_PLACEHOLDER acompanha o mapper", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("cor sem hex no backend chega na PDP com o placeholder", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              docs: [{ slug: "p", nome: "P", cores: [{ nome: "cromia digital", codigo: "01" }] }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    const produto = await getProdutoBySlug("p");
    expect(produto?.cores[0].hex).toBe(HEX_PLACEHOLDER);
    expect(hexConhecido(produto?.cores[0])).toBeUndefined();
  });
});
