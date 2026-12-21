// Paleta BB do SITE: hex por codigo de cor (2 digitos, com zero a esquerda).
//
// Os produtos "Colors" cadastram a cor do corpo (base) so pelo CODIGO e deixam o
// `hex` vazio no dado. O mapper (lib/produtos.ts, hexDaCor) entao preenche esse hex
// vazio com um cinza neutro de placeholder, e a bolinha do seletor saia sempre
// "gelo" em vez da cor real. Este mapa da ao front a cor certa por codigo.
//
// Cobre TODOS os codigos de cor usados no cadastro que tem hex gravado em algum
// produto (45 de 46): padrao (02..18), Cristal (30..38), Green Fibras (50..57) e
// Green Plasticaria (70..80). O valor de cada codigo e o hex MAIS FREQUENTE gravado
// nos produtos (snapshot do cadastro de 21/12, 200 produtos do site): e a tabela que
// o site ja mostrava. O comentario de cada linha traz o nome e a contagem (quantas
// cores com aquele codigo tem exatamente este hex, do total com hex gravado).
//
// Fica de fora so o codigo 01 ("cromia digital"): nenhum produto grava hex pra ele
// (nao e uma cor, e impressao colorida), entao hexPorCodigo devolve undefined.
//
// ATENCAO: existe outra tabela de hex no admin (collection cores-bb) que diverge
// desta. Ela NAO e usada aqui; a decisao de fonte unica fica pra depois.
export const PALETA_HEX: Record<string, string> = {
  // Padrao
  "02": "#1f1f1f", // Preto (63 de 65)
  "03": "#f4f4f1", // Branco (63 de 63)
  "04": "#f6c832", // Amarelo (63 de 65)
  "05": "#f26b21", // Alaranjado (63 de 65)
  "06": "#5b3f2a", // Cafe (63 de 65)
  "07": "#e9dcc3", // Creme (62 de 64)
  "08": "#d7c4a1", // Natural (63 de 65)
  "09": "#bfc4c7", // Prata (63 de 63)
  "10": "#b07fd0", // Lilas (63 de 65)
  "11": "#1f4aa8", // Azul Royal (63 de 65)
  "12": "#3e9b40", // Verde (61 de 64)
  "13": "#cf2029", // Vermelho (63 de 65)
  "14": "#c6922f", // Dourado (63 de 65)
  "15": "#8dd600", // Verde Neon (63 de 65)
  "16": "#e6e600", // Amarelo Neon (63 de 65)
  "17": "#ff2d8e", // Rosa Neon (63 de 65)
  "18": "#ff6a1f", // Alaranjado Neon (62 de 65)
  // Cristal
  "30": "#8fb8e6", // Azul Cristal (12 de 12)
  "31": "#9fd6a6", // Verde Cristal (12 de 12)
  "32": "#e68a8a", // Vermelho Cristal (12 de 12)
  "33": "#cdb0e0", // Lilas Cristal (12 de 12)
  "34": "#dfe6ea", // Cristal (17 de 18)
  "35": "#c4e86b", // Verde Neon Cristal (12 de 12)
  "36": "#eef08a", // Amarelo Neon Cristal (12 de 12)
  "37": "#ff9ac6", // Rosa Neon Cristal (13 de 13)
  "38": "#ffb07a", // Alaranjado Neon Cristal (12 de 12)
  // Green Fibras
  "50": "#b48a5a", // Green Fibras Madeira (40 de 41)
  "51": "#7a5235", // Green Fibras Coco (40 de 41)
  "52": "#d9c28b", // Green Fibras Palha (40 de 40)
  "53": "#a98fb0", // Green Fibras Lilas (41 de 41)
  "54": "#5d7fa3", // Green Fibras Azul (41 de 41)
  "55": "#6f8f5a", // Green Fibras Verde (41 de 41)
  "56": "#a85a4e", // Green Fibras Vermelho (40 de 40)
  "57": "#c9b15a", // Green Fibras Amarelo (39 de 39)
  // Green Plasticaria
  "70": "#e07a3c", // Green Plasticaria Alaranjado (44 de 44)
  "71": "#e3c04a", // Green Plasticaria Amarelo (44 de 44)
  "72": "#4e8f54", // Green Plasticaria Verde (44 de 44)
  "73": "#3f6fae", // Green Plasticaria Azul (45 de 45)
  "74": "#9a7bb5", // Green Plasticaria Lilas (44 de 44)
  "75": "#d06a9a", // Green Plasticaria Rosa (44 de 44)
  "76": "#c0413c", // Green Plasticaria Vermelho (44 de 44)
  "77": "#eceae2", // Green Plasticaria Branco (44 de 44)
  "78": "#8f9295", // Green Plasticaria Cinza (44 de 44)
  "79": "#2b2b2b", // Green Plasticaria Preto (44 de 44)
  "80": "#8a8f72", // Green Plasticaria Mix (44 de 44)
};

// Cinza neutro que o mapper (lib/produtos.ts, hexDaCor) grava quando a cor chega
// SEM hex do backend. Nao e a cor do produto: e so um preenchimento pro swatch
// renderizar. Mantido aqui pra PDP saber diferenciar "cor conhecida" de "sem cor".
export const HEX_PLACEHOLDER = "#cbd5e1";

const HEX_VALIDO = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

// Hex de um codigo de cor, ou undefined quando o codigo nao esta no mapa (01 cromia
// digital, codigo novo ou cor sem codigo). Normaliza para 2 digitos: o dado vem como
// "02", mas tolera "2".
export function hexPorCodigo(codigo?: string): string | undefined {
  if (!codigo) return undefined;
  const k = codigo.trim();
  return PALETA_HEX[k] ?? PALETA_HEX[k.padStart(2, "0")];
}

// Hex CONHECIDO de uma cor de produto, pra decidir entre bolinha (tem cor) e chip
// com nome (ultimo recurso). Ordem: 1) codigo no mapa acima; 2) hex proprio da cor,
// desde que seja um hex de verdade (#rgb ou #rrggbb) e nao o placeholder do mapper.
// Devolve undefined quando nao ha cor nenhuma (hex vazio, texto "null", placeholder).
export function hexConhecido(cor?: { codigo?: string; hex?: string }): string | undefined {
  if (!cor) return undefined;
  const porCodigo = hexPorCodigo(cor.codigo);
  if (porCodigo) return porCodigo;
  const proprio = (cor.hex ?? "").trim();
  if (!HEX_VALIDO.test(proprio)) return undefined;
  return proprio.toLowerCase() === HEX_PLACEHOLDER ? undefined : proprio;
}
