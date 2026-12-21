// Busca de produtos do catalogo (campo de busca do cabecalho -> /catalogo?q=...).
// Funcao unica para decidir se um produto casa com o termo digitado, por TEXTO
// (nome, categoria, descricao, material) ou pelo CODIGO do produto no site
// (codigoSite, ex. "113GC"), que e como o cliente e o time comercial costumam pedir.

import type { Produto } from "@/lib/types";

// Texto sem acento e em minusculo, para comparar sem diferenca de caixa/acento.
export const normalizarTexto = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Codigo "compacto": sem acento, minusculo e SEM separadores (espaco, hifen,
// sublinhado, ponto, barra). Assim "113 gc", "113-GC" e "113GC" viram "113gc", e os
// codigos que tem espaco no cadastro ("233 PB", "332GC CL") casam digitados com ou
// sem o espaco.
export const compactarCodigo = (s: string): string =>
  normalizarTexto(s).replace(/[\s\-_./\\]+/g, "");

// Separa o codigo compacto em NUMERO inicial + SUFIXO ("113gc" -> "113" + "gc").
function partesDoCodigo(compacto: string): { numero: string; sufixo: string } {
  const m = /^(\d*)(.*)$/.exec(compacto);
  return { numero: m?.[1] ?? "", sufixo: m?.[2] ?? "" };
}

// O termo digitado casa com o codigo do produto? Regras:
//  - so vale para termo que COMECA com numero (todo codigo do site comeca com
//    numero). Termo de palavra ("squeeze", "caneca") nunca casa por codigo, entao a
//    busca por texto continua trazendo exatamente o que trazia;
//  - o NUMERO tem que ser igual: "113" traz 113, 113G e 113GC, mas nao 1132 nem 1138;
//  - o sufixo digitado (se houver) tem que estar no sufixo do codigo: "113g" traz
//    113G e 113GC; "332 pb" traz 332 PB e 332G PB.
// Codigo que nao comeca com numero (nao existe hoje) so casa se for digitado inteiro.
export function codigoCasaBusca(codigoSite: string | undefined, termo: string): boolean {
  if (!codigoSite) return false;
  const codigo = compactarCodigo(codigoSite);
  const digitado = compactarCodigo(termo);
  if (!codigo || !digitado) return false;
  const c = partesDoCodigo(codigo);
  const t = partesDoCodigo(digitado);
  if (!t.numero) return false;
  if (!c.numero) return codigo === digitado;
  return c.numero === t.numero && c.sufixo.includes(t.sufixo);
}

// O produto casa com o termo da busca? Termo vazio casa com tudo. Por TEXTO a regra
// e a de sempre: o termo (sem acento/caixa) precisa aparecer em nome + categoria +
// descricao + material. Por CODIGO, ver codigoCasaBusca.
export function produtoCasaBusca(
  produto: Produto,
  termo: string,
  nomeCategoria: (slug: string) => string,
): boolean {
  const nq = normalizarTexto(termo);
  if (!nq) return true;
  const alvo = normalizarTexto(
    `${produto.nome} ${nomeCategoria(produto.categoria)} ${produto.descricao} ${produto.material}`,
  );
  return alvo.includes(nq) || codigoCasaBusca(produto.codigoSite, termo);
}
