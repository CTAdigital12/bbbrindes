"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

// Item do orcamento no modelo cor BASE x ACESSORIO + ate 3 quantidades (task
// 9910008, reuniao Joy 25/11). O carrinho guarda o VALOR da cor de cada bloco
// (corBase/corAcessorio) e tambem o ROTULO do bloco (rotuloBase/rotuloAcessorio,
// ex. "Garrafa"/"Tampa") para exibir "Garrafa preto - Tampa creme" na gaveta e no
// orcamento sem precisar do produto completo. `qtds` sao as quantidades pedidas
// (1 obrigatoria + ate 2 opcionais, cada uma >= minimo). `codigoSite` acompanha o
// item para exibir "Cod. X". `imagem` segue crua (o display resolve via imgSrc).
export type ItemOrcamento = {
  produtoSlug: string;
  nome: string;
  // Cor do bloco BASE (ex. "Preto"). Opcional (produto de cor unica pode nao ter).
  corBase?: string;
  // Cor do bloco ACESSORIO (ex. "Creme"), so quando o produto tem o 2o bloco.
  corAcessorio?: string;
  // Rotulo do bloco base/acessorio (ex. "Garrafa"/"Tampa"), para a exibicao.
  rotuloBase?: string;
  rotuloAcessorio?: string;
  // Quantidades pedidas (ate 3). A 1a e obrigatoria; as demais sao faixas extras.
  qtds: number[];
  imagem?: string;
  // Codigo do produto no site (Payload: codigoSite). Opcional.
  codigoSite?: string;
  // Minimo de pedido do produto (gravado no ADD a partir de produto.quantidadeMinima).
  // Opcional e ADITIVO: item antigo do localStorage vem sem o campo, e quem consome
  // cai no fallback (?? 100). Permite validar o minimo por produto na /orcamento.
  quantidadeMinima?: number;
  // Escolha de cores de impressao (da logo) POR FAIXA, alinhada ao array `qtds`
  // (mesmo indice). Cada posicao: inteiro 0..coresImpressaoMax escolhido pelo
  // cliente (0 = "Sem impressao"), ou `null` = ainda nao escolhido. ADITIVO: item
  // antigo do localStorage vem sem o campo (vira [] -> todas null na normalizacao).
  coresImpressao?: (number | null)[];
  // Numero maximo de cores de impressao do produto (gravado no ADD a partir de
  // produto.coresImpressaoMax). Define as opcoes (0..max) e serve pra validar/editar
  // a escolha na /orcamento. Opcional e ADITIVO: ausente (item antigo ou backend sem
  // o campo) = 0, ou seja, so "Sem impressao", sem travar o envio.
  coresImpressaoMax?: number;
  // Produto aceita impressao em Cromia (policromia). Quando true, o seletor por
  // faixa mostra a opcao "Cromia" (sentinela CROMIA) depois do numero maximo de
  // cores, e a escolha de uma faixa pode ser um numero 0..max OU CROMIA (OR
  // mutuamente exclusivo: a Cromia e o numero dividem a mesma posicao). Aditivo e
  // opcional: item antigo ou produto sem o campo vem undefined (tratado como sem Cromia).
  temCromia?: boolean;
};

// Shape legado do item (antes da reuniao Joy): cor unica como string + 1 quantidade.
// Usado so na MIGRACAO do que ja estava salvo no localStorage do usuario.
type ItemLegado = Partial<ItemOrcamento> & {
  cor?: string;
  quantidade?: number;
};

type CartContextValue = {
  itens: ItemOrcamento[];
  // Soma das unidades de todos os itens (todas as faixas de todos os itens).
  totalItens: number;
  // Numero de produtos distintos no orcamento (uma entrada por produto+cores).
  // E o que o selo do botao "Orcamento" mostra.
  totalProdutos: number;
  adicionar: (item: ItemOrcamento) => void;
  // Altera UMA das quantidades (slot 0..2) de um item. Permite 0 (faixa vazia);
  // a regra de minimo e exibida na UI, nao travada aqui.
  alterarQuantidade: (index: number, slot: number, quantidade: number) => void;
  // Define a escolha de cores de impressao de UMA faixa (slot 0..2) de um item.
  // `valor` = inteiro 0..max (preso ao max do item), o sentinela CROMIA (so aceito
  // em item com temCromia) ou null (limpa a escolha).
  definirCoresImpressao: (index: number, slot: number, valor: number | null) => void;
  // Aplica uma transformacao PURA a todos os itens (ex.: sincronizar o item com o
  // cadastro atual do produto na /orcamento). A funcao devolve o MESMO objeto quando
  // nao ha o que mudar; se nenhum item mudou, o carrinho nao e regravado.
  atualizarItens: (transformar: (item: ItemOrcamento) => ItemOrcamento) => void;
  remover: (index: number) => void;
  limpar: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "bbbrindes:orcamento";

// Valor-sentinela da escolha "Cromia" (impressao em policromia) de uma faixa.
// Ocupa a MESMA posicao da escolha numerica de cores (coresImpr[slot], 0..max),
// entao escolher Cromia desmarca qualquer numero e escolher um numero desmarca a
// Cromia (OR mutuamente exclusivo). So e valido em produto/item com temCromia;
// fora disso e descartado (vira null ou 0, nunca fica como Cromia).
export const CROMIA = -1;

// Produto SO CROMIA: nao aceita numero de cores (max 0) e aceita Cromia. O catalogo
// do CRM so tem a linha Cromia desses produtos (nao existe "sem impressao"), entao a
// unica escolha possivel e a Cromia: ela vale sozinha, sem o cliente precisar clicar.
export function ehSoCromia(it: Pick<ItemOrcamento, "coresImpressaoMax" | "temCromia">): boolean {
  const max = typeof it.coresImpressaoMax === "number" ? it.coresImpressaoMax : 0;
  return max < 1 && it.temCromia === true;
}

// Saneia a escolha de cores de impressao de UMA faixa contra a configuracao do
// produto (max + Cromia). So Cromia: sempre CROMIA (converte tambem o "sem
// impressao" salvo por um carrinho antigo). Cromia so passa em produto com Cromia.
// Numero precisa ser inteiro 0..max. Qualquer outra coisa vira null (sem escolha).
export function sanearEscolhaImpressao(
  v: unknown,
  coresImpressaoMax: number,
  temCromia: boolean,
): number | null {
  if (ehSoCromia({ coresImpressaoMax, temCromia })) return CROMIA;
  if (temCromia && v === CROMIA) return CROMIA;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= coresImpressaoMax
    ? v
    : null;
}

// Soma as quantidades validas (> 0) de um item.
export const somaQtds = (qtds: number[]): number =>
  (qtds ?? []).reduce((acc, n) => acc + (typeof n === "number" && n > 0 ? n : 0), 0);

// Texto das cores de um item: "Garrafa preto - Tampa creme" (rotulo + cor em
// minusculo, juntados por " - "). Rotulo cai em "Cor" quando vazio. Sem cor,
// devolve string vazia. Compartilhado pela gaveta, orcamento, sucesso e exit.
export function coresDoItem(it: ItemOrcamento): string {
  const partes: string[] = [];
  if (it.corBase) partes.push(`${it.rotuloBase || "Cor"} ${it.corBase.toLowerCase()}`);
  if (it.corAcessorio) partes.push(`${it.rotuloAcessorio || "Cor"} ${it.corAcessorio.toLowerCase()}`);
  return partes.join(" · ");
}

// Rotulo curto da escolha de cores de impressao de uma faixa, para exibir na
// gaveta, no orcamento e na confirmacao. 0 = "Sem impressao"; 1 = "1 cor"; N >= 2 =
// "N cores". null (ainda nao escolhido) devolve string vazia.
export function rotuloCoresImpr(n: number | null | undefined): string {
  if (n === CROMIA) return "Cromia";
  if (n === 0) return "Sem impressão";
  if (typeof n === "number" && n >= 1) return `${n} ${n === 1 ? "cor" : "cores"}`;
  return "";
}

// Escolha EFETIVA de cores de impressao de uma faixa (slot). Com max 0 e SEM Cromia
// (produto sem o campo ou item legado) a unica opcao e "Sem impressao" (0), entao a
// faixa e sempre considerada escolhida (devolve 0). Com max >= 1 OU temCromia,
// devolve a escolha salva (numero 0..max ou o sentinela CROMIA) ou null (ainda sem
// escolha). E a fonte unica da verdade para EXIBIR, VALIDAR e ENVIAR a escolha;
// mantem o front consistente mesmo em item legado/corrompido.
export function coresImprEfetiva(it: ItemOrcamento, slot: number): number | null {
  const max = typeof it.coresImpressaoMax === "number" ? it.coresImpressaoMax : 0;
  const v = it.coresImpressao?.[slot];
  // So Cromia (max 0 + temCromia): a Cromia e a UNICA opcao, entao vale sempre, mesmo
  // que o item salvo traga null ou 0 ("sem impressao" de um carrinho antigo).
  if (ehSoCromia(it)) return CROMIA;
  // Cromia e uma escolha valida em produto com Cromia.
  if (it.temCromia && v === CROMIA) return CROMIA;
  // Sem impressao configuravel (max 0) e sem Cromia: so resta "Sem impressao" (0).
  if (max <= 0 && !it.temCromia) return 0;
  return typeof v === "number" ? v : null;
}

// Normaliza qualquer item (novo OU legado) para o shape atual. MIGRACAO: converte
// o item antigo ({cor, quantidade}) para o novo ({corBase: cor, qtds: [quantidade]})
// sem jogar fora nada que o usuario ja tinha salvo. Tolerante a dado corrompido.
export function normalizarItem(raw: ItemLegado): ItemOrcamento {
  const qtdsBrutas = Array.isArray(raw.qtds)
    ? raw.qtds
    : typeof raw.quantidade === "number"
      ? [raw.quantidade]
      : [];
  const coresImpressaoMax =
    typeof raw.coresImpressaoMax === "number" && raw.coresImpressaoMax >= 0
      ? Math.trunc(raw.coresImpressaoMax)
      : 0;
  const temCromia = raw.temCromia === true;
  const ciBruto = Array.isArray(raw.coresImpressao) ? raw.coresImpressao : [];
  // Guarda o indice ORIGINAL de cada faixa, pra alinhar coresImpressao ao
  // compactar/truncar qtds (o array de cores segue o mesmo filtro das quantidades).
  // Quantidade invalida (texto, negativa, NaN) conta como 0 (faixa sem quantidade).
  const brutas = qtdsBrutas
    .map((n) => Math.trunc(Number(n)))
    .map((n, i) => ({ n: Number.isFinite(n) && n > 0 ? n : 0, i }));
  // FAIXA LEMBRADA: sem quantidade, mas com a escolha de impressao salva. E o caso de
  // quem apagou o campo de quantidade pra redigitar (alterarQuantidade guarda a
  // escolha). So Cromia nao precisa lembrar nada: a Cromia vale sempre.
  const lembrada = ({ n, i }: { n: number; i: number }) =>
    n === 0 &&
    !ehSoCromia({ coresImpressaoMax, temCromia }) &&
    sanearEscolhaImpressao(ciBruto[i], coresImpressaoMax, temCromia) !== null;
  // Regra de sempre: so entram as faixas COM quantidade, compactadas e no maximo 3
  // (cada uma leva a propria escolha junto).
  const positivas = brutas.filter(({ n }) => n > 0).slice(0, 3);
  // A escolha lembrada so pode voltar na MESMA posicao de faixa em que foi feita. Se a
  // compactacao mudou alguma faixa de lugar (havia faixa vazia antes de uma com
  // quantidade), nenhuma faixa vazia e mantida: quem digitar ali de novo escolhe a
  // impressao de novo. Mandar ao CRM uma escolha que o cliente fez para OUTRA faixa e
  // pior do que pedir a escolha outra vez.
  const semDeslocamento = positivas.every(({ i }, k) => i === k);
  // Sem deslocamento, as faixas vazias logo depois das com quantidade ficam (ate a
  // ultima LEMBRADA, dentro das 3 posicoes), cada uma na posicao original, pra escolha
  // voltar quando o cliente redigitar a quantidade mesmo depois de recarregar a
  // pagina. Faixa vazia nunca e enviada (o envio so monta linha com quantidade > 0).
  const vazias = semDeslocamento ? brutas.slice(positivas.length, 3) : [];
  const ultimaLembrada = vazias.reduce((u, p, k) => (lembrada(p) ? k : u), -1);
  const pares = [...positivas, ...vazias.slice(0, ultimaLembrada + 1)];
  const qtds = pares.map(({ n }) => n);
  // Alinha coresImpressao a qtds: para cada faixa mantida, preserva a escolha salva
  // (inteiro 0..max) ou cai em null (nao escolhido). Item legado (sem o campo) vira
  // tudo null; com max 0 isso nao trava nada (coresImprEfetiva devolve 0). O
  // sentinela CROMIA passa intacto SO quando o produto/item tem Cromia; e produto SO
  // CROMIA grava CROMIA em toda faixa (ver sanearEscolhaImpressao).
  const coresImpressao = pares.map(({ i }) =>
    sanearEscolhaImpressao(ciBruto[i], coresImpressaoMax, temCromia),
  );
  return {
    produtoSlug: typeof raw.produtoSlug === "string" ? raw.produtoSlug : "",
    nome: typeof raw.nome === "string" ? raw.nome : "",
    // corBase novo; cai no `cor` legado quando ausente.
    corBase: raw.corBase ?? raw.cor ?? undefined,
    corAcessorio: raw.corAcessorio ?? undefined,
    rotuloBase: raw.rotuloBase ?? undefined,
    rotuloAcessorio: raw.rotuloAcessorio ?? undefined,
    qtds,
    imagem: raw.imagem,
    codigoSite: raw.codigoSite,
    // Aditivo: item legado (sem o campo) fica undefined e cai no fallback na UI.
    quantidadeMinima:
      typeof raw.quantidadeMinima === "number" ? raw.quantidadeMinima : undefined,
    coresImpressao,
    coresImpressaoMax,
    temCromia,
  };
}

// Chave de deduplicacao: mesmo produto + mesma cor base + mesma cor acessorio.
const chaveDedup = (it: ItemOrcamento): string =>
  `${it.produtoSlug}|${it.corBase ?? ""}|${it.corAcessorio ?? ""}`;

export function CartProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemOrcamento[]>([]);
  const [carregado, setCarregado] = useState(false);

  // Carrega do localStorage no primeiro render (somente client), migrando
  // itens no formato antigo para o novo. Nunca quebra um orcamento ja salvo.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const bruto = JSON.parse(raw) as unknown;
        if (Array.isArray(bruto)) setItens(bruto.map((i) => normalizarItem(i as ItemLegado)));
      }
    } catch {
      // ignora dados corrompidos
    }
    setCarregado(true);
  }, []);

  // Persiste sempre que o carrinho muda.
  useEffect(() => {
    if (!carregado) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(itens));
  }, [itens, carregado]);

  function adicionar(item: ItemOrcamento) {
    const novo = normalizarItem(item);
    setItens((atual) => {
      const i = atual.findIndex((it) => chaveDedup(it) === chaveDedup(novo));
      if (i >= 0) {
        // Mesmo produto e mesmas cores: o usuario reconfigurou. A ultima selecao
        // vence (substitui as quantidades/imagem), em vez de somar: com faixas de
        // quantidade somar nao faz sentido.
        const copia = [...atual];
        copia[i] = novo;
        return copia;
      }
      return [...atual, novo];
    });
  }

  function alterarQuantidade(index: number, slot: number, quantidade: number) {
    if (slot < 0 || slot > 2) return;
    setItens((atual) =>
      atual.map((it, i) => {
        if (i !== index) return it;
        const qtds = it.qtds.slice(0, 3);
        const ci = (it.coresImpressao ?? []).slice(0, 3);
        while (qtds.length <= slot && qtds.length < 3) qtds.push(0);
        qtds[slot] = Math.max(0, Math.trunc(Number.isFinite(quantidade) ? quantidade : 0));
        // Mantem coresImpressao alinhado a qtds: faixa nova nasce sem escolha (null).
        // Faixa ZERADA GUARDA a escolha: quem apaga o campo pra redigitar a quantidade
        // passa por 0 no meio do caminho e nao pode perder, sem aviso, o que ja tinha
        // escolhido. Enquanto a faixa esta sem quantidade a escolha fica so guardada:
        // o seletor some da tela e a faixa nao e validada nem enviada (tudo isso olha
        // quantidade > 0).
        while (ci.length < qtds.length) ci.push(null);
        ci.length = qtds.length;
        // So Cromia: faixa com quantidade ja nasce com a unica escolha possivel (e a
        // faixa zerada volta a null, como sempre: nao ha escolha a guardar).
        if (ehSoCromia(it)) ci[slot] = qtds[slot] > 0 ? CROMIA : null;
        return { ...it, qtds, coresImpressao: ci };
      }),
    );
  }

  function definirCoresImpressao(index: number, slot: number, valor: number | null) {
    if (slot < 0 || slot > 2) return;
    setItens((atual) =>
      atual.map((it, i) => {
        if (i !== index) return it;
        const max = typeof it.coresImpressaoMax === "number" ? it.coresImpressaoMax : 0;
        const ci = (it.coresImpressao ?? []).slice(0, 3);
        // Alinha o array ao tamanho de qtds antes de gravar a escolha do slot.
        while (ci.length < it.qtds.length) ci.push(null);
        ci[slot] = ehSoCromia(it)
          ? // So Cromia: nao existe outra escolha (nem "sem impressao", nem limpar).
            CROMIA
          : valor === null
            ? null
            : it.temCromia && valor === CROMIA
              ? // Cromia: so aceita em item com temCromia; passa intacta (ignora o max).
                CROMIA
              : Math.min(Math.max(0, Math.trunc(valor)), Math.max(0, max));
        return { ...it, coresImpressao: ci };
      }),
    );
  }

  // Estavel (useCallback) para poder entrar em dependencias de efeito de quem usa.
  const atualizarItens = useCallback(
    (transformar: (item: ItemOrcamento) => ItemOrcamento) => {
      setItens((atual) => {
        const novos = atual.map(transformar);
        return novos.every((n, i) => n === atual[i]) ? atual : novos;
      });
    },
    [],
  );

  function remover(index: number) {
    setItens((atual) => atual.filter((_, i) => i !== index));
  }

  function limpar() {
    setItens([]);
  }

  const totalItens = itens.reduce((acc, it) => acc + somaQtds(it.qtds), 0);
  const totalProdutos = itens.length;

  return (
    <CartContext.Provider
      value={{
        itens,
        totalItens,
        totalProdutos,
        adicionar,
        alterarQuantidade,
        definirCoresImpressao,
        atualizarItens,
        remover,
        limpar,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart deve ser usado dentro de CartProvider");
  return ctx;
}
