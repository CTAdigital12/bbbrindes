import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import type { FotoComposta } from "@/lib/foto-composta";
import PalcoComposto, { recorteCorpo, recorteTampa } from "./PalcoComposto";

const CONTORNO: FotoComposta["contorno"] = [
  [20, 20],
  [50, 22],
  [80, 20],
];

afterEach(() => cleanup());

describe("recortes da foto composta", () => {
  it("tampa: tudo acima do contorno, com a linha seguindo reta ate as bordas", () => {
    expect(recorteTampa(CONTORNO)).toBe(
      "polygon(0% 0%, 100% 0%, 100% 20%, 80% 20%, 50% 22%, 20% 20%, 0% 20%)",
    );
  });

  it("corpo com o mesmo quadro da tampa: abaixo do contorno, subindo a sobreposicao", () => {
    // ret identidade: os pontos so sobem 0,35% (a faixa escondida atras da tampa).
    expect(recorteCorpo(CONTORNO, [0, 0, 100, 100])).toBe(
      "polygon(-100% 19.65%, 20% 19.65%, 50% 21.65%, 80% 19.65%, 200% 19.65%, 200% 200%, -100% 200%)",
    );
  });

  it("corpo com outro encaixe: converte o contorno pra caixa da foto de corpo", () => {
    // Caixa do corpo: comeca em -10% / -5% e mede 120% x 110% do quadro da tampa.
    const r = recorteCorpo(CONTORNO, [-10, -5, 120, 110]);
    // x: (20 - -10) / 120 = 25%; y: (20 - 0,35 - -5) / 110 = 22,409%.
    expect(r).toContain("25% 22.409%");
    // x: (50 + 10) / 120 = 50%; y: (22 - 0,35 + 5) / 110 = 24,227%.
    expect(r).toContain("50% 24.227%");
    expect(r.startsWith("polygon(-100% 22.409%")).toBe(true);
    expect(r.endsWith("200% 200%, -100% 200%)")).toBe(true);
  });
});

describe("PalcoComposto", () => {
  const composta: FotoComposta = {
    proporcao: [208, 591],
    contorno: CONTORNO,
    tampas: ["https://cdn/tampa.webp"],
    corpos: {},
  };

  it("empilha corpo (por baixo) e tampa (por cima, com o id mimg) e avisa quando o corpo falha", () => {
    const aoFalharCorpo = vi.fn();
    let zoom: HTMLElement | null = null;
    const { container } = render(
      <PalcoComposto
        composta={composta}
        tampaSrc="https://cdn/tampa.webp"
        corpoSrc="https://cdn/corpo.webp"
        ret={[-1, -2, 102, 103]}
        alt="Squeeze (Garrafa: Vermelho)"
        refZoom={(el) => {
          zoom = el;
        }}
        aoFalharCorpo={aoFalharCorpo}
      />,
    );
    const comp = container.querySelector("#mcomp");
    expect(comp).toBeTruthy();
    // O zoom do palco vai no conjunto, nao em uma camada so.
    expect(zoom).toBe(comp);
    const imgs = Array.from(container.querySelectorAll("#mcomp .comp-in img"));
    expect(imgs.map((i) => i.className)).toEqual(["corpo", "tampa"]);
    const [corpo, tampa] = imgs as HTMLImageElement[];
    expect(corpo.getAttribute("src")).toBe("https://cdn/corpo.webp");
    expect(corpo.getAttribute("alt")).toBe("");
    expect(corpo.style.left).toBe("-1%");
    expect(corpo.style.top).toBe("-2%");
    expect(corpo.style.width).toBe("102%");
    expect(corpo.style.height).toBe("103%");
    expect(tampa.id).toBe("mimg");
    expect(tampa.getAttribute("src")).toBe("https://cdn/tampa.webp");
    expect(tampa.getAttribute("alt")).toBe("Squeeze (Garrafa: Vermelho)");
    fireEvent.error(corpo);
    expect(aoFalharCorpo).toHaveBeenCalledTimes(1);
  });
});
