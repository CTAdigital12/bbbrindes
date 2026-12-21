import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { CROMIA } from "@/lib/cart";
import SeletorCoresImpressao from "./SeletorCoresImpressao";

// Seletor de cores de impressao por faixa. Regra nova (rede de seguranca do pedido):
// produto SO CROMIA (sem numero de cores, com Cromia) mostra so "Cromia", ja
// selecionada, e avisa o dono do estado sem o cliente clicar. O catalogo do CRM so
// tem a linha Cromia desses produtos: "Sem impressao" derrubava o pedido.

afterEach(() => cleanup());

const opcoes = (sel: HTMLSelectElement) => Array.from(sel.options).map((o) => o.textContent);

describe("SeletorCoresImpressao: produto so Cromia (max 0 + temCromia)", () => {
  it("mostra so 'Cromia', ja selecionada, sem 'Sem impressao' nem 'Selecione'", () => {
    render(<SeletorCoresImpressao max={0} temCromia valor={null} onEscolher={() => {}} />);
    const sel = screen.getByRole("combobox") as HTMLSelectElement;
    expect(opcoes(sel)).toEqual(["Cromia"]);
    expect(sel.value).toBe(String(CROMIA));
  });

  it("grava a Cromia sozinho quando a faixa ainda nao tem escolha (sem clique)", () => {
    const onEscolher = vi.fn();
    render(<SeletorCoresImpressao max={0} temCromia valor={null} onEscolher={onEscolher} />);
    expect(onEscolher).toHaveBeenCalledWith(CROMIA);
  });

  it("converte um 'sem impressao' (0) antigo em Cromia", () => {
    const onEscolher = vi.fn();
    render(<SeletorCoresImpressao max={0} temCromia valor={0} onEscolher={onEscolher} />);
    expect(onEscolher).toHaveBeenCalledWith(CROMIA);
  });

  it("nao chama nada quando a faixa ja esta em Cromia (sem laco)", () => {
    const onEscolher = vi.fn();
    const { rerender } = render(
      <SeletorCoresImpressao max={0} temCromia valor={CROMIA} onEscolher={onEscolher} />,
    );
    rerender(<SeletorCoresImpressao max={0} temCromia valor={CROMIA} onEscolher={onEscolher} />);
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("nao mostra o aviso de 'escolha' (nao ha o que escolher)", () => {
    render(<SeletorCoresImpressao max={0} temCromia valor={null} erro onEscolher={() => {}} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("SeletorCoresImpressao: demais produtos nao mudam", () => {
  it("numero de cores + Cromia: 'Selecione', 0..max e Cromia, sem escolha automatica", () => {
    const onEscolher = vi.fn();
    render(<SeletorCoresImpressao max={2} temCromia valor={null} onEscolher={onEscolher} />);
    const sel = screen.getByRole("combobox") as HTMLSelectElement;
    expect(opcoes(sel)).toEqual(["Selecione", "Sem impressão", "1 cor", "2 cores", "Cromia"]);
    expect(sel.value).toBe("");
    expect(onEscolher).not.toHaveBeenCalled();
    fireEvent.change(sel, { target: { value: "0" } });
    expect(onEscolher).toHaveBeenCalledWith(0);
  });

  it("so numero de cores (sem Cromia): 'Sem impressao' continua disponivel", () => {
    const onEscolher = vi.fn();
    render(<SeletorCoresImpressao max={1} valor={null} onEscolher={onEscolher} />);
    const sel = screen.getByRole("combobox") as HTMLSelectElement;
    expect(opcoes(sel)).toEqual(["Selecione", "Sem impressão", "1 cor"]);
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("sem impressao configuravel (max 0, sem Cromia): nao renderiza nada", () => {
    const onEscolher = vi.fn();
    const { container } = render(
      <SeletorCoresImpressao max={0} valor={null} onEscolher={onEscolher} />,
    );
    expect(container.firstChild).toBeNull();
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("mostra o aviso quando a faixa esta em erro", () => {
    render(<SeletorCoresImpressao max={2} valor={null} erro onEscolher={() => {}} />);
    expect(screen.getByRole("alert").textContent).toMatch(/Escolha o número de cores/);
  });
});
