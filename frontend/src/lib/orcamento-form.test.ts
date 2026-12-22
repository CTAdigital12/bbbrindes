import { describe, it, expect, beforeEach } from "vitest";
import type { ItemOrcamento } from "@/lib/cart";
import {
  lerProdutoCadastro,
  problemaDoItem,
  problemaQuantidade,
  type Cadastro,
} from "@/lib/validarCarrinho";
import {
  CHAVE_RASCUNHO,
  faixasSemCores,
  lerRascunho,
  limparRascunho,
  listarPendencias,
  motivoRemover,
  primeiroCampoComErro,
  rotuloDoItem,
  salvarRascunho,
  semCorBase,
  temOutroItemValido,
  validarCampos,
  type FormOrcamento,
} from "./orcamento-form";

// Regras puras do formulario da /orcamento. O que importa aqui: (1) validarCampos
// reprova EXATAMENTE o que a pagina sempre reprovou, agora com o texto do erro; e
// (2) listarPendencias fica vazia se, e somente se, o gate do envio deixa passar.

const FORM_OK: FormOrcamento = {
  nome: "Teste Automatizado",
  empresa: "Teste Interno",
  telefone: "(11) 99999-0000",
  email: "teste@example.invalid",
};

const item = (over: Partial<ItemOrcamento> = {}): ItemOrcamento => ({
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

const cadastroDe = (docs: unknown[], consultados: string[]): Cadastro => {
  const produtos = new Map();
  for (const d of docs) {
    const p = lerProdutoCadastro(d);
    if (p) produtos.set(p.slug, p);
  }
  return { consultados: new Set(consultados), produtos };
};

const SLUG_113 = "squeeze-113gc";
const doc113 = {
  slug: SLUG_113,
  cores: [{ nome: "Preto" }, { nome: "Amarelo" }],
  variacao: {
    baseNaoPreencher: false,
    acessorioNaoPreencher: false,
    coresAcessorio: [{ nome: "Green Fibras Azul" }],
  },
  coresImpressaoMax: 6,
  quantidadeMinima: 100,
};
const item113 = (over: Partial<ItemOrcamento> = {}): ItemOrcamento =>
  item({
    produtoSlug: SLUG_113,
    nome: "Squeeze 550",
    codigoSite: "113GC",
    corBase: "Amarelo",
    corAcessorio: "Green Fibras Azul",
    rotuloBase: "Garrafa",
    rotuloAcessorio: "Tampa",
    coresImpressaoMax: 6,
    ...over,
  });

// A regra ANTIGA da pagina (validar() antes desta mudanca), copiada como estava, pra
// provar que a nova reprova e aprova os mesmos formularios.
function regraAntiga(form: FormOrcamento): string[] {
  const e: string[] = [];
  if (!form.nome.trim()) e.push("nome");
  if (!form.empresa.trim()) e.push("empresa");
  if (!form.telefone.trim()) e.push("telefone");
  if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) e.push("email");
  return e.sort();
}

// O gate do envio (as 6 condicoes do `enviar`), sobre os mesmos dados.
function gatePassa(d: {
  form: FormOrcamento;
  consentimento: boolean;
  itens: ItemOrcamento[];
  cadastro: Cadastro | null;
}): boolean {
  const camposOk = Object.keys(validarCampos(d.form)).length === 0;
  const qtdOk = !d.itens.some((it) => problemaQuantidade(it));
  const coresOk = Object.keys(faixasSemCores(d.itens)).length === 0;
  const corBaseOk = !d.itens.some((it) => it.corAcessorio && !it.corBase);
  const cadastroOk = !d.itens.some((it) => problemaDoItem(it, d.cadastro));
  return camposOk && d.consentimento && qtdOk && coresOk && corBaseOk && cadastroOk;
}

describe("validarCampos", () => {
  it("formulario completo nao tem erro", () => {
    expect(validarCampos(FORM_OK)).toEqual({});
    expect(primeiroCampoComErro(validarCampos(FORM_OK))).toBeNull();
  });

  it("cada campo com problema ganha o proprio texto", () => {
    expect(validarCampos({ nome: " ", empresa: "", telefone: "", email: "" })).toEqual({
      nome: "Informe seu nome.",
      empresa: "Informe o nome da empresa.",
      telefone: "Informe seu WhatsApp com DDD.",
      email: "Informe seu e-mail.",
    });
    expect(validarCampos({ ...FORM_OK, email: "teste@example" }).email).toMatch(
      /Informe um e-mail válido/,
    );
  });

  it("o primeiro campo com erro segue a ordem da tela (nome, empresa, e-mail, WhatsApp)", () => {
    expect(primeiroCampoComErro(validarCampos({ ...FORM_OK, telefone: "", email: "x" }))).toBe(
      "email",
    );
    expect(primeiroCampoComErro(validarCampos({ ...FORM_OK, telefone: "" }))).toBe("telefone");
    expect(primeiroCampoComErro(validarCampos({ nome: "", empresa: "", telefone: "", email: "" }))).toBe(
      "nome",
    );
  });

  it("reprova e aprova EXATAMENTE os mesmos formularios da regra antiga", () => {
    const valores = {
      nome: ["Fulano", "", "   "],
      empresa: ["ACME", "", " "],
      telefone: ["(11) 99999-0000", "", " ", "1"],
      email: [
        "a@b.co",
        "",
        " ",
        "teste@example",
        "teste",
        "@b.co",
        "a@.co",
        "a@b.",
        " a@b.co",
        "a@b.co ",
        "a b@c.d",
        "a@b@c.d",
        "a@b.c.d",
      ],
    };
    let casos = 0;
    for (const nome of valores.nome)
      for (const empresa of valores.empresa)
        for (const telefone of valores.telefone)
          for (const email of valores.email) {
            const form = { nome, empresa, telefone, email };
            expect(Object.keys(validarCampos(form)).sort()).toEqual(regraAntiga(form));
            casos++;
          }
    expect(casos).toBe(3 * 3 * 4 * 13);
  });
});

describe("travas de item", () => {
  it("faixasSemCores: so faixa com quantidade e sem escolha, em produto com impressao", () => {
    expect(faixasSemCores([item()])).toEqual({});
    expect(faixasSemCores([item({ coresImpressao: [null] })])).toEqual({ "0-0": true });
    // Faixa vazia com escolha guardada nao conta; faixa vazia sem escolha tambem nao.
    expect(faixasSemCores([item({ qtds: [100, 0], coresImpressao: [1, null] })])).toEqual({});
    // Produto sem impressao configuravel nunca trava.
    expect(faixasSemCores([item({ coresImpressaoMax: 0, coresImpressao: [null] })])).toEqual({});
    expect(
      faixasSemCores([item(), item({ qtds: [100, 300], coresImpressao: [1, null] })]),
    ).toEqual({ "1-1": true });
  });

  it("semCorBase: so acusa quando ha tampa e falta a garrafa", () => {
    expect(semCorBase(item({ corBase: undefined, corAcessorio: "Palha" }))).toBe(true);
    expect(semCorBase(item({ corBase: "Preto", corAcessorio: "Palha" }))).toBe(false);
    expect(semCorBase(item({ corBase: undefined, corAcessorio: undefined }))).toBe(false);
  });

  it("motivoRemover e temOutroItemValido: item antigo ao lado do mesmo produto refeito", () => {
    const cad = cadastroDe([doc113], [SLUG_113]);
    const antigo = item113({ corBase: "Preto", corAcessorio: "Preto" });
    const novo = item113();
    expect(motivoRemover(antigo, cad)).toBe("cores");
    expect(motivoRemover(novo, cad)).toBeNull();
    expect(motivoRemover(item113(), cadastroDe([], [SLUG_113]))).toBe("produto");
    expect(motivoRemover(item113({ corBase: undefined }), null)).toBe("base");
    // Sem cadastro (falha aberta) o item antigo nao e acusado.
    expect(motivoRemover(antigo, null)).toBeNull();

    expect(temOutroItemValido([antigo, novo], 0, cad)).toBe(true);
    expect(temOutroItemValido([antigo], 0, cad)).toBe(false);
    // Dois antigos nao contam um pelo outro; produto diferente tambem nao.
    expect(temOutroItemValido([antigo, { ...antigo, corBase: "Roxo" }], 0, cad)).toBe(false);
    expect(temOutroItemValido([antigo, item()], 0, cad)).toBe(false);
  });

  it("rotuloDoItem: codigo (ou nome) e as cores, pra distinguir itens do mesmo produto", () => {
    expect(rotuloDoItem(item113())).toBe("Cód. 113GC (Garrafa amarelo · Tampa green fibras azul)");
    expect(rotuloDoItem(item({ codigoSite: undefined }))).toBe("Copo 200 (Cor azul)");
    expect(rotuloDoItem(item({ codigoSite: undefined, corBase: undefined }))).toBe("Copo 200");
  });
});

describe("listarPendencias", () => {
  const cad = cadastroDe([doc113], [SLUG_113]);
  const base = { form: FORM_OK, consentimento: true, itens: [item()], cadastro: null };

  it("tudo certo: lista vazia", () => {
    expect(listarPendencias(base)).toEqual([]);
  });

  it("itens primeiro (ordem da tela), depois os campos e o aceite, cada um com o alvo", () => {
    const lista = listarPendencias({
      form: { ...FORM_OK, email: "teste@example", telefone: "" },
      consentimento: false,
      itens: [
        item({ qtds: [0] }),
        item({ qtds: [100, 300], coresImpressao: [1, null] }),
        item({ qtds: [100, 40], coresImpressao: [1, 1] }),
      ],
      cadastro: null,
    });
    expect(lista.map((p) => [p.alvo, p.texto])).toEqual([
      ["qtd-0-0", "Cód. 200C (Cor azul): informe a quantidade (mínimo de 100 unidades)."],
      [
        "impr-1-1-sel",
        "Cód. 200C (Cor azul): escolha as cores de impressão da faixa de 300 unidades.",
      ],
      ["qtd-2-1", "Cód. 200C (Cor azul): cada quantidade deve ser no mínimo 100 unidades."],
      ["f-email", "Informe um e-mail válido, como nome@empresa.com.br."],
      ["f-tel", "Informe seu WhatsApp com DDD."],
      ["f-aceite", "Marque o aceite da Política de Privacidade."],
    ]);
    // Chaves unicas (viram key de lista no React).
    expect(new Set(lista.map((p) => p.chave)).size).toBe(lista.length);
  });

  it("item que precisa sair vira UMA linha (os outros problemas dele nao importam)", () => {
    const antigo = item113({ corBase: "Preto", corAcessorio: "Preto", qtds: [0] });
    const lista = listarPendencias({ ...base, itens: [antigo, item113()], cadastro: cad });
    expect(lista).toEqual([
      {
        chave: "remover-0",
        alvo: "oi-0-aviso",
        texto:
          "Cód. 113GC (Garrafa preto · Tampa preto): as cores não batem com o cadastro atual. Remova este item da lista.",
      },
    ]);
    const semBase = listarPendencias({ ...base, itens: [item113({ corBase: undefined })] });
    expect(semBase[0].texto).toMatch(/o item está sem a cor da base\. Remova este item da lista\./);
    const fora = listarPendencias({
      ...base,
      itens: [item113()],
      cadastro: cadastroDe([], [SLUG_113]),
    });
    expect(fora[0].texto).toMatch(/o produto não está mais disponível\. Remova este item da lista\./);
  });

  it("fica vazia se, e somente se, o gate do envio deixa passar", () => {
    const forms = [FORM_OK, { ...FORM_OK, email: "teste@example" }, { ...FORM_OK, telefone: "" }];
    const listas: ItemOrcamento[][] = [
      [item()],
      [item({ qtds: [0] })],
      [item({ qtds: [50] })],
      [item({ qtds: [100, 40], coresImpressao: [1, 1] })],
      [item({ coresImpressao: [null] })],
      [item({ qtds: [100, 0], coresImpressao: [1, 2] })],
      [item({ qtds: [0, 300], coresImpressao: [1, 2] })],
      [item113()],
      [item113({ corBase: "Preto", corAcessorio: "Preto" })],
      [item113({ corBase: undefined })],
      [item113({ corBase: "Preto", corAcessorio: "Preto" }), item113()],
      [item(), item113({ corAcessorio: undefined, rotuloAcessorio: undefined })],
      [item({ coresImpressaoMax: 0, coresImpressao: [null] })],
      [item({ coresImpressaoMax: 0, temCromia: true, coresImpressao: [null] })],
    ];
    const cadastros = [null, cad, cadastroDe([], [SLUG_113])];
    let casos = 0;
    let passaram = 0;
    for (const form of forms)
      for (const consentimento of [true, false])
        for (const itens of listas)
          for (const cadastro of cadastros) {
            const d = { form, consentimento, itens, cadastro };
            const passa = gatePassa(d);
            expect(listarPendencias(d).length === 0).toBe(passa);
            casos++;
            if (passa) passaram++;
          }
    expect(casos).toBe(3 * 2 * 14 * 3);
    // O conjunto de casos cobre os dois lados (nao e um teste que so ve bloqueio).
    expect(passaram).toBeGreaterThan(5);
    expect(passaram).toBeLessThan(casos);
  });
});

describe("rascunho do formulario (sessionStorage)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it("salva e le de volta so os 4 campos, no sessionStorage", () => {
    expect(lerRascunho()).toBeNull();
    salvarRascunho(FORM_OK);
    expect(lerRascunho()).toEqual(FORM_OK);
    expect(Object.keys(JSON.parse(window.sessionStorage.getItem(CHAVE_RASCUNHO) ?? "{}")).sort()).toEqual([
      "email",
      "empresa",
      "nome",
      "telefone",
    ]);
    expect(window.localStorage.length).toBe(0);
  });

  it("nao guarda nada alem dos 4 campos, mesmo que o objeto traga mais", () => {
    const comExtras = { ...FORM_OK, consentimento: true, website: "x" } as FormOrcamento;
    salvarRascunho(comExtras);
    const bruto = window.sessionStorage.getItem(CHAVE_RASCUNHO) ?? "";
    expect(bruto).not.toMatch(/consentimento|website/);
  });

  it("formulario todo vazio apaga o rascunho; limparRascunho tambem", () => {
    salvarRascunho(FORM_OK);
    salvarRascunho({ nome: "", empresa: "", telefone: "", email: "" });
    expect(window.sessionStorage.getItem(CHAVE_RASCUNHO)).toBeNull();
    salvarRascunho(FORM_OK);
    limparRascunho();
    expect(lerRascunho()).toBeNull();
  });

  it("dado corrompido ou de tipo errado nunca quebra: vira vazio ou e cortado no limite", () => {
    window.sessionStorage.setItem(CHAVE_RASCUNHO, "{nao e json");
    expect(lerRascunho()).toBeNull();
    window.sessionStorage.setItem(CHAVE_RASCUNHO, "null");
    expect(lerRascunho()).toBeNull();
    window.sessionStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ nome: 7, empresa: null, email: [] }));
    expect(lerRascunho()).toBeNull();
    window.sessionStorage.setItem(
      CHAVE_RASCUNHO,
      JSON.stringify({ nome: "N".repeat(300), empresa: 5, telefone: "1".repeat(40), email: "e".repeat(300) }),
    );
    expect(lerRascunho()).toEqual({
      nome: "N".repeat(80),
      empresa: "",
      telefone: "1".repeat(15),
      email: "e".repeat(120),
    });
  });
});
