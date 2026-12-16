import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import SeletorCoresImpressao from "./SeletorCoresImpressao";
import { CROMIA } from "@/lib/cart";

// Sem `globals: true` no vitest.config, o auto-cleanup do testing-library nao roda:
// desmonta a cada teste na mao pra um render nao vazar pro proximo.
afterEach(cleanup);

// Seletor de cores de impressao redesenhado: LISTA de opcoes (radios num
// radiogroup) no lugar do antigo dropdown. Componente controlado (sem estado
// proprio): a escolha chega por `valor` e os cliques disparam `onEscolher`. Estes
// testes garantem o contrato que o PDP e a /orcamento dependem: escolher um numero
// de cores, escolher Cromia, e o OR exclusivo (Cromia e numero dividem o `valor`,
// entao marcar um desmarca o outro).

function radio(nome: string) {
  return screen.getByRole("radio", { name: nome }) as HTMLInputElement;
}

describe("SeletorCoresImpressao (lista de opcoes)", () => {
  it("lista Sem impressao, 1..max e Cromia quando o produto tem Cromia", () => {
    render(
      <SeletorCoresImpressao max={3} valor={null} onEscolher={() => {}} temCromia idGrupo="t1" />,
    );
    expect(radio("Sem impressão")).toBeTruthy();
    expect(radio("1 cor")).toBeTruthy();
    expect(radio("3 cores")).toBeTruthy();
    expect(radio("Cromia")).toBeTruthy();
    // Nenhuma marcada quando valor = null.
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  });

  it("nao mostra Cromia quando o produto nao tem", () => {
    render(<SeletorCoresImpressao max={3} valor={null} onEscolher={() => {}} idGrupo="t2" />);
    expect(screen.queryByRole("radio", { name: "Cromia" })).toBeNull();
  });

  it("clicar em 1 cor escolhe 1; clicar em 3 cores escolhe 3", () => {
    const onEscolher = vi.fn();
    render(
      <SeletorCoresImpressao max={6} valor={null} onEscolher={onEscolher} temCromia idGrupo="t3" />,
    );
    fireEvent.click(radio("1 cor"));
    expect(onEscolher).toHaveBeenLastCalledWith(1);
    fireEvent.click(radio("3 cores"));
    expect(onEscolher).toHaveBeenLastCalledWith(3);
  });

  it("clicar em Cromia escolhe o sentinela CROMIA", () => {
    const onEscolher = vi.fn();
    render(
      <SeletorCoresImpressao max={6} valor={3} onEscolher={onEscolher} temCromia idGrupo="t4" />,
    );
    // Com valor 3, o numero esta marcado e a Cromia nao.
    expect(radio("3 cores").checked).toBe(true);
    expect(radio("Cromia").checked).toBe(false);
    // Escolher Cromia dispara CROMIA (o estado do pai troca o `valor`, desmarcando o numero).
    fireEvent.click(radio("Cromia"));
    expect(onEscolher).toHaveBeenLastCalledWith(CROMIA);
  });

  it("Cromia e numero sao exclusivos: valor=CROMIA marca so a Cromia", () => {
    render(
      <SeletorCoresImpressao max={6} valor={CROMIA} onEscolher={() => {}} temCromia idGrupo="t5" />,
    );
    expect(radio("Cromia").checked).toBe(true);
    expect(radio("1 cor").checked).toBe(false);
    expect(radio("6 cores").checked).toBe(false);
    expect(radio("Sem impressão").checked).toBe(false);
  });

  it("marca o radiogroup como invalido quando erro", () => {
    render(
      <SeletorCoresImpressao max={3} valor={null} onEscolher={() => {}} erro idGrupo="t6" />,
    );
    const grupo = screen.getByRole("radiogroup");
    expect(grupo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("nao renderiza nada sem numero de cores e sem Cromia", () => {
    const { container } = render(
      <SeletorCoresImpressao max={0} valor={null} onEscolher={() => {}} idGrupo="t7" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("produto so com Cromia (max 0) ainda mostra Sem impressao + Cromia", () => {
    render(<SeletorCoresImpressao max={0} valor={null} onEscolher={() => {}} temCromia idGrupo="t8" />);
    expect(radio("Sem impressão")).toBeTruthy();
    expect(radio("Cromia")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "1 cor" })).toBeNull();
  });
});
