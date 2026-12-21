// Paleta oficial BB: hex por codigo de cor (2 digitos, com zero a esquerda).
//
// Os produtos "Colors" cadastram a cor do corpo (base) so pelo CODIGO (02..18) e
// deixam o `hex` vazio no dado. O mapper (lib/produtos.ts, hexDaCor) entao preenche
// esse hex vazio com um cinza neutro de placeholder, e a bolinha/ponto do seletor
// sai sempre "gelo" em vez da cor real. Este mapa traz os valores OFICIAIS dos 17
// codigos padrao (02..18) para o front pintar o swatch com a cor certa.
//
// So cobre os codigos padrao (02..18): cor especial (01 "cromia digital"), Green
// Fibras (50..57), tons especiais (30..38) e demais ja vem com hex proprio no dado
// e NAO devem passar por aqui (hexPorCodigo devolve undefined pra eles, e o
// chamador cai no hex proprio da cor). Valores conferidos contra o catalogo de
// import _catalogo-12_10/cores-por-codigo-regenerado.json (sao os mesmos que os
// produtos de palette identica, ex. 113/300/441, ja trazem preenchidos).
export const PALETA_HEX: Record<string, string> = {
  "02": "#1f1f1f", // Preto
  "03": "#f4f4f1", // Branco
  "04": "#f6c832", // Amarelo
  "05": "#f26b21", // Alaranjado
  "06": "#5b3f2a", // Cafe
  "07": "#e9dcc3", // Creme
  "08": "#d7c4a1", // Natural
  "09": "#bfc4c7", // Prata
  "10": "#b07fd0", // Lilas
  "11": "#1f4aa8", // Azul Royal
  "12": "#3e9b40", // Verde
  "13": "#cf2029", // Vermelho
  "14": "#c6922f", // Dourado
  "15": "#8dd600", // Verde Neon
  "16": "#e6e600", // Amarelo Neon
  "17": "#ff2d8e", // Rosa Neon
  "18": "#ff6a1f", // Alaranjado Neon
};

// Hex oficial de um codigo de cor padrao, ou undefined quando o codigo nao esta no
// mapa (cor especial / Green Fibras / sem codigo), caso em que o chamador usa o hex
// proprio da cor. Normaliza para 2 digitos: o dado vem como "02", mas tolera "2".
export function hexPorCodigo(codigo?: string): string | undefined {
  if (!codigo) return undefined;
  const k = codigo.trim();
  return PALETA_HEX[k] ?? PALETA_HEX[k.padStart(2, "0")];
}
