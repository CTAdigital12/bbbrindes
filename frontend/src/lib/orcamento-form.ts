// Regras PURAS do formulario da /orcamento (sem React, sem DOM), pra poderem ser
// testadas sozinhas:
//  - validarCampos: a mesma regra de sempre dos 4 campos, agora devolvendo o TEXTO do
//    erro de cada campo (antes era so uma borda vermelha, sem mensagem);
//  - faixasSemCores e semCorBase: as travas de item que ja existiam na pagina;
//  - listarPendencias: a lista do que falta pra enviar, usada no resumo "Seu pedido
//    ainda NAO foi enviado". Ela so DESCREVE as travas; quem decide se o pedido sai
//    continua sendo o gate do `enviar` na pagina, com as mesmas condicoes.

import { coresDoItem, coresImprEfetiva, type ItemOrcamento } from "@/lib/cart";
import {
  minimoDoItem,
  problemaDoItem,
  problemaQuantidade,
  type Cadastro,
  type ProblemaItem,
} from "@/lib/validarCarrinho";

export type FormOrcamento = { nome: string; empresa: string; telefone: string; email: string };
export type CampoForm = keyof FormOrcamento;
// Texto do erro de cada campo com problema (campo sem problema nao aparece).
export type ErrosForm = Partial<Record<CampoForm, string>>;

// Ordem dos campos NA TELA (o foco vai para o primeiro com problema) e o id de cada um.
export const ORDEM_CAMPOS: CampoForm[] = ["nome", "empresa", "email", "telefone"];
export const ID_CAMPO: Record<CampoForm, string> = {
  nome: "f-nome",
  empresa: "f-empresa",
  email: "f-email",
  telefone: "f-tel",
};
export const ID_ACEITE = "f-aceite";
export const ID_RESUMO = "orc-resumo";

const fmt = (n: number) => n.toLocaleString("pt-BR");

// Mesmas condicoes que a pagina sempre usou: nome, empresa e WhatsApp nao podem ser
// vazios; o e-mail precisa existir e ter o formato algo@algo.algo, sem espacos.
export function validarCampos(form: FormOrcamento): ErrosForm {
  const e: ErrosForm = {};
  if (!form.nome.trim()) e.nome = "Informe seu nome.";
  if (!form.empresa.trim()) e.empresa = "Informe o nome da empresa.";
  if (!form.telefone.trim()) e.telefone = "Informe seu WhatsApp com DDD.";
  if (!form.email.trim()) e.email = "Informe seu e-mail.";
  else if (!/^\S+@\S+\.\S+$/.test(form.email)) {
    e.email = "Informe um e-mail válido, como nome@empresa.com.br.";
  }
  return e;
}

// Primeiro campo com problema, na ordem da tela (null = nenhum).
export function primeiroCampoComErro(erros: ErrosForm): CampoForm | null {
  return ORDEM_CAMPOS.find((c) => !!erros[c]) ?? null;
}

// Faixas (item k, slot) com quantidade e SEM escolha de cores de impressao. Chave:
// `${k}-${slot}`. So produto com impressao configuravel (numero de cores OU Cromia)
// entra; sem nada disso a unica opcao e "Sem impressao" e nada trava.
export function faixasSemCores(lista: ItemOrcamento[]): Record<string, boolean> {
  const e: Record<string, boolean> = {};
  lista.forEach((it, k) => {
    if ((it.coresImpressaoMax ?? 0) < 1 && !it.temCromia) return;
    it.qtds.forEach((q, slot) => {
      if (q > 0 && coresImprEfetiva(it, slot) === null) e[`${k}-${slot}`] = true;
    });
  });
  return e;
}

// REDE DE SEGURANCA (heuristica): item com cor de acessorio (tampa) preenchida mas
// SEM cor de base (garrafa) e um composto que escapou sem a cor da garrafa (corBase
// null derrubava o pedido no CRM). O ItemOrcamento nao carrega a flag "base
// obrigatoria", por isso a heuristica: so acusa quando ha tampa mas falta garrafa,
// nunca produto de 1 seletor.
export function semCorBase(it: ItemOrcamento): boolean {
  return !!it.corAcessorio && !it.corBase;
}

// Por que um item precisa SAIR da lista pra o pedido poder ser enviado (null = nao
// precisa): o cadastro atual acusou (cores ou produto) ou esta sem a cor da base.
export type MotivoRemover = ProblemaItem["tipo"] | "base";
export function motivoRemover(it: ItemOrcamento, cadastro: Cadastro | null): MotivoRemover | null {
  const p = problemaDoItem(it, cadastro);
  if (p) return p.tipo;
  return semCorBase(it) ? "base" : null;
}

// Existe OUTRO item do mesmo produto na lista que esta ok? E o caso de quem refez o
// item pela pagina do produto: o antigo continua la e so falta remover.
export function temOutroItemValido(
  itens: ItemOrcamento[],
  k: number,
  cadastro: Cadastro | null,
): boolean {
  const alvo = itens[k];
  if (!alvo) return false;
  return itens.some(
    (it, i) => i !== k && it.produtoSlug === alvo.produtoSlug && !motivoRemover(it, cadastro),
  );
}

// Como o item e chamado no resumo: o codigo (curto) ou, sem codigo, o nome; e as
// cores entre parenteses, pra distinguir dois itens do mesmo produto.
export function rotuloDoItem(it: ItemOrcamento): string {
  const cores = coresDoItem(it);
  return `${it.codigoSite ? `Cód. ${it.codigoSite}` : it.nome}${cores ? ` (${cores})` : ""}`;
}

// Id do campo de quantidade de uma faixa e do aviso de "remova este item".
export const idQuantidade = (k: number, slot: number) => `qtd-${k}-${slot}`;
export const idAvisoItem = (k: number) => `oi-${k}-aviso`;
// Id do <select> de cores de impressao (montado pelo SeletorCoresImpressao a partir
// do idGrupo `impr-${k}-${slot}`).
export const idSeletorCores = (k: number, slot: number) => `impr-${k}-${slot}-sel`;

// Uma pendencia: o que falta, em uma frase, e o id do elemento onde se resolve.
export type Pendencia = { chave: string; texto: string; alvo: string };

// Tudo o que trava o envio agora, na ordem da tela (itens da lista primeiro, depois
// os campos e o aceite). Lista vazia = o gate do `enviar` deixa passar: cada entrada
// corresponde a uma das condicoes dele (campos, aceite, quantidade, cores de
// impressao, cor da base, cadastro atual).
export function listarPendencias(dados: {
  form: FormOrcamento;
  consentimento: boolean;
  itens: ItemOrcamento[];
  cadastro: Cadastro | null;
}): Pendencia[] {
  const { form, consentimento, itens, cadastro } = dados;
  const lista: Pendencia[] = [];
  const semCores = faixasSemCores(itens);

  itens.forEach((it, k) => {
    const rotulo = rotuloDoItem(it);
    // Item que precisa sair: os outros problemas dele deixam de importar.
    const motivo = motivoRemover(it, cadastro);
    if (motivo) {
      const porque =
        motivo === "produto"
          ? "o produto não está mais disponível"
          : motivo === "base"
            ? "o item está sem a cor da base"
            : "as cores não batem com o cadastro atual";
      lista.push({
        chave: `remover-${k}`,
        texto: `${rotulo}: ${porque}. Remova este item da lista.`,
        alvo: idAvisoItem(k),
      });
      return;
    }
    const min = minimoDoItem(it);
    const pq = problemaQuantidade(it);
    if (pq === "vazio") {
      lista.push({
        chave: `qtd-${k}`,
        texto: `${rotulo}: informe a quantidade (mínimo de ${fmt(min)} unidades).`,
        alvo: idQuantidade(k, 0),
      });
    } else if (pq === "minimo") {
      // Leva ate a primeira faixa fora da regra: a 1a (obrigatoria) abaixo do minimo
      // ou uma opcional preenchida abaixo do minimo.
      const q0 = it.qtds[0] ?? 0;
      const slot = q0 < min ? 0 : it.qtds.findIndex((q, s) => s > 0 && q > 0 && q < min);
      lista.push({
        chave: `qtd-${k}`,
        texto: `${rotulo}: cada quantidade deve ser no mínimo ${fmt(min)} unidades.`,
        alvo: idQuantidade(k, Math.max(0, slot)),
      });
    }
    it.qtds.forEach((q, slot) => {
      if (!semCores[`${k}-${slot}`]) return;
      lista.push({
        chave: `cores-${k}-${slot}`,
        texto: `${rotulo}: escolha as cores de impressão da faixa de ${fmt(q)} unidades.`,
        alvo: idSeletorCores(k, slot),
      });
    });
  });

  const erros = validarCampos(form);
  for (const campo of ORDEM_CAMPOS) {
    const texto = erros[campo];
    if (texto) lista.push({ chave: `campo-${campo}`, texto, alvo: ID_CAMPO[campo] });
  }
  if (!consentimento) {
    lista.push({
      chave: "aceite",
      texto: "Marque o aceite da Política de Privacidade.",
      alvo: ID_ACEITE,
    });
  }
  return lista;
}

// ---------------------------------------------------------------------------
// RASCUNHO DO FORMULARIO (sessionStorage): nome, empresa, e-mail e WhatsApp
// sobrevivem a sair da /orcamento e voltar NA MESMA ABA (ex.: ir ate a pagina do
// produto refazer um item). Antes a pessoa voltava e encontrava tudo em branco.
//  - sessionStorage, nao localStorage: vale so para a aba e some quando ela fecha;
//  - o ACEITE da Politica de Privacidade NAO e guardado: tem que ser marcado de novo;
//  - e apagado quando o pedido e enviado com sucesso.
// Nunca lanca: navegador sem storage (modo privado restrito) so perde o conforto.
// ---------------------------------------------------------------------------
export const CHAVE_RASCUNHO = "bbbrindes:orcamento-form";

// Mesmo limite de caracteres dos campos na tela.
const LIMITE: Record<CampoForm, number> = { nome: 80, empresa: 80, email: 120, telefone: 15 };

function armazenamento(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

// Le o rascunho salvo. null = nao ha nada aproveitavel (vazio, corrompido ou sem
// storage). So devolve texto, cortado no limite de cada campo.
export function lerRascunho(): FormOrcamento | null {
  try {
    const bruto = armazenamento()?.getItem(CHAVE_RASCUNHO);
    if (!bruto) return null;
    const dado = JSON.parse(bruto) as Partial<Record<CampoForm, unknown>> | null;
    if (!dado || typeof dado !== "object") return null;
    const texto = (c: CampoForm) => {
      const v = dado[c];
      return typeof v === "string" ? v.slice(0, LIMITE[c]) : "";
    };
    const form: FormOrcamento = {
      nome: texto("nome"),
      empresa: texto("empresa"),
      telefone: texto("telefone"),
      email: texto("email"),
    };
    return ORDEM_CAMPOS.some((c) => form[c] !== "") ? form : null;
  } catch {
    return null;
  }
}

// Guarda SO os 4 campos (nunca o aceite nem o honeypot). Formulario todo vazio apaga
// o rascunho, pra nao deixar chave vazia para tras.
export function salvarRascunho(form: FormOrcamento): void {
  try {
    const s = armazenamento();
    if (!s) return;
    if (ORDEM_CAMPOS.every((c) => form[c] === "")) {
      s.removeItem(CHAVE_RASCUNHO);
      return;
    }
    s.setItem(
      CHAVE_RASCUNHO,
      JSON.stringify({
        nome: form.nome,
        empresa: form.empresa,
        telefone: form.telefone,
        email: form.email,
      }),
    );
  } catch {
    // sem storage (ou cota cheia): segue sem rascunho
  }
}

export function limparRascunho(): void {
  try {
    armazenamento()?.removeItem(CHAVE_RASCUNHO);
  } catch {
    // sem storage: nada a limpar
  }
}
