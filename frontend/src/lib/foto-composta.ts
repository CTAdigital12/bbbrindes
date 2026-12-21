// FOTO COMPOSTA da PDP (squeezes e cantis Green Fibras: 109G/GC, 110G/GC, 113G/GC,
// 114G/GC, 125G/GC).
//
// Esses produtos tem garrafa em 17 cores e tampa Green Fibras em 2 ou 6 cores, mas
// so existe foto de "garrafa NATURAL + tampa X". O cliente escolhia garrafa vermelha
// com tampa verde e via garrafa natural com tampa verde. A solucao compoe a foto em
// DUAS camadas com fotos reais:
//   - corpo = foto do produto IRMAO comum (109, 110, 113, 114, 125) na cor da garrafa;
//   - tampa = foto do proprio produto na cor de tampa escolhida.
// O corte acompanha a base da tampa (um poligono, porque a base e curva).
//
// As fotos do banco nao tem o mesmo recorte, entao o encaixe e MEDIDO foto a foto
// por scripts/foto-composta-medir.py e gravado em data/foto-composta-medidas.ts.
// Este modulo cruza a medida com o cadastro NO BUILD (page.tsx) e entrega pra PDP so
// o recorte do produto da pagina. Sem mudanca de schema e sem mexer no admin.

import type { Produto } from "@/lib/types";

// CHAVE da foto composta na PDP. Esta DESLIGADA: a composta e uma montagem de duas
// fotos (corpo do produto irmao + tampa do proprio produto) e o cliente ainda nao
// aprovou mostrar montagem. Desligada, a PDP dos 10 produtos se comporta como a dos
// outros produtos de tampa independente: foto normal, e a legenda dupla avisa com o
// selo "nao aparece na foto" a cor que a foto nao mostra.
// Para RELIGAR: trocar para `true` (resolver, PalcoComposto, tabela de medidas e
// script continuam no repo, so nao sao usados).
export const FOTO_COMPOSTA_ATIVA: boolean = false;

// Retangulo de encaixe da foto de corpo, em % do quadro da foto de tampa:
// [esquerda, topo, largura, altura].
export type RetanguloCorpo = [number, number, number, number];

// Medida de UM produto composto (uma entrada da tabela gerada).
export type MedidaFotoComposta = {
  // codigoSite do produto irmao, dono das fotos de corpo.
  irmao: string;
  // Largura e altura (px) do quadro da foto de tampa: da a proporcao do palco.
  proporcao: number[];
  // Base da tampa: pontos [x, y] em % do quadro da foto de tampa, da esquerda pra
  // direita. Acima dessa linha vale a foto de tampa; abaixo, a foto de corpo.
  contorno: number[][];
  // Arquivo da foto de tampa medida, por CODIGO da cor de tampa.
  tampas: Record<string, string>;
  // Arquivo da foto de corpo medida + encaixe, por CODIGO da cor da garrafa.
  corpos: Record<string, { arquivo: string; ret: number[] }>;
};

// O que a PDP recebe (so do produto da pagina, ja com as URLs resolvidas).
export type FotoComposta = {
  proporcao: [number, number];
  contorno: [number, number][];
  // Fotos de tampa (URL crua, igual a variacao.acessorio.cores[].imagem) que podem
  // ser compostas: so entram as que ainda sao o arquivo medido.
  tampas: string[];
  // Foto de corpo por NOME da cor de garrafa do produto (a selecao da PDP e por nome).
  corpos: Record<string, { src: string; ret: RetanguloCorpo }>;
};

// Nome do arquivo de uma URL de midia do Payload (ultimo trecho do caminho, sem
// query). E a chave que amarra a foto cadastrada a foto que foi medida.
export function arquivoDaUrl(url?: string): string {
  if (!url) return "";
  const semQuery = url.split(/[?#]/)[0];
  const nome = semQuery.slice(semQuery.lastIndexOf("/") + 1);
  try {
    return decodeURIComponent(nome);
  } catch {
    return nome;
  }
}

// Monta a foto composta do produto, ou undefined quando ele nao e um dos produtos
// medidos, quando o irmao nao esta no catalogo, ou quando nenhuma foto bate com a
// medida. Regra de seguranca: uma cor so entra se a foto cadastrada HOJE e o mesmo
// arquivo que foi medido. Foto trocada no admin = a cor sai da composicao (a PDP
// volta a mostrar a foto normal) ate o script de medida rodar de novo.
export function resolverFotoComposta(
  produto: Produto,
  catalogo: Produto[],
  medidas: Record<string, MedidaFotoComposta>,
): FotoComposta | undefined {
  const medida = produto.codigoSite ? medidas[produto.codigoSite] : undefined;
  if (!medida) return undefined;
  const irmao = catalogo.find((p) => p.codigoSite === medida.irmao);
  if (!irmao) return undefined;

  const tampas: string[] = [];
  for (const cor of produto.variacao?.acessorio.cores ?? []) {
    if (!cor.codigo || !cor.imagem) continue;
    if (medida.tampas[cor.codigo] === arquivoDaUrl(cor.imagem)) tampas.push(cor.imagem);
  }

  const corpos: FotoComposta["corpos"] = {};
  for (const cor of produto.cores ?? []) {
    const m = cor.codigo ? medida.corpos[cor.codigo] : undefined;
    if (!m || m.ret.length !== 4) continue;
    const corIrmao = irmao.cores.find((c) => c.codigo === cor.codigo);
    if (!corIrmao?.imagem || arquivoDaUrl(corIrmao.imagem) !== m.arquivo) continue;
    corpos[cor.nome] = { src: corIrmao.imagem, ret: [m.ret[0], m.ret[1], m.ret[2], m.ret[3]] };
  }

  if (tampas.length === 0 || Object.keys(corpos).length === 0) return undefined;
  if (medida.proporcao.length !== 2 || medida.contorno.length < 2) return undefined;
  return {
    proporcao: [medida.proporcao[0], medida.proporcao[1]],
    contorno: medida.contorno.map((p) => [p[0], p[1]] as [number, number]),
    tampas,
    corpos,
  };
}

// O que a pagina do produto (page.tsx) passa pra PDP: a composta resolvida quando a
// chave esta ligada, undefined quando esta desligada (nem chega a cruzar as fotos).
// `ativa` so existe como parametro pra poder testar os dois lados da chave.
export function fotoCompostaDaPagina(
  produto: Produto,
  catalogo: Produto[],
  medidas: Record<string, MedidaFotoComposta>,
  ativa: boolean = FOTO_COMPOSTA_ATIVA,
): FotoComposta | undefined {
  if (!ativa) return undefined;
  return resolverFotoComposta(produto, catalogo, medidas);
}
