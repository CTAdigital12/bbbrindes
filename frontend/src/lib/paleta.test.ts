import { describe, it, expect } from "vitest";
import { PALETA_HEX, hexPorCodigo } from "./paleta";

// Paleta oficial (FIX 2): os codigos padrao 02..18 vem com hex vazio no dado dos
// produtos "Colors"; este mapa traz o hex oficial pra bolinha nao ficar cinza.
describe("hexPorCodigo (paleta oficial BB)", () => {
  it("devolve o hex oficial dos 17 codigos padrao (02..18)", () => {
    expect(hexPorCodigo("02")).toBe("#1f1f1f"); // Preto
    expect(hexPorCodigo("07")).toBe("#e9dcc3"); // Creme
    expect(hexPorCodigo("11")).toBe("#1f4aa8"); // Azul Royal
    expect(hexPorCodigo("18")).toBe("#ff6a1f"); // Alaranjado Neon
    // O mapa cobre exatamente os 17 codigos padrao.
    expect(Object.keys(PALETA_HEX)).toHaveLength(17);
  });

  it("normaliza codigo de 1 digito para 2 (02 == 2)", () => {
    expect(hexPorCodigo("2")).toBe("#1f1f1f");
    expect(hexPorCodigo(" 02 ")).toBe("#1f1f1f");
  });

  it("devolve undefined para codigos fora da paleta padrao", () => {
    // Cromia digital (01), Green Fibras (50..57) e tons especiais ja tem hex proprio.
    expect(hexPorCodigo("01")).toBeUndefined();
    expect(hexPorCodigo("52")).toBeUndefined();
    expect(hexPorCodigo("99")).toBeUndefined();
    expect(hexPorCodigo(undefined)).toBeUndefined();
    expect(hexPorCodigo("")).toBeUndefined();
  });
});
