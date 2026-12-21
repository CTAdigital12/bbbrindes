// Pedido minimo "geral" do site, para as frases que falam do site inteiro (faixa
// do topo e subtitulo do catalogo). O minimo de cada produto e definido no admin
// (produto.quantidadeMinima) e ja aparece na pagina e no card dele. Aqui sai so o
// MENOR entre os produtos do site, lido do cadastro no build, pra essas frases
// nunca carregarem um numero escrito a mao no codigo.

// O minimo exato que serve para o texto: numero inteiro maior que zero. Ausente,
// zero, negativo, quebrado ou texto ficam de fora.
export function minimoValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor > 0;
}

// Aceita tanto o doc cru do Payload (que traz `canais`) quanto o Produto ja
// mapeado (que nao traz: a lista do site ja chega filtrada).
type ComMinimo = {
  quantidadeMinima?: unknown;
  canais?: { site?: boolean | null } | null;
};

// Menor pedido minimo entre os produtos que aparecem no site. Produto com
// `canais.site === false` nao aparece no site e nao conta. Sem nenhum valor
// valido devolve null, e quem chama mostra a frase sem numero.
export function menorMinimoDoSite(produtos: readonly ComMinimo[] | null | undefined): number | null {
  let menor: number | null = null;
  for (const produto of produtos ?? []) {
    if (!produto || produto.canais?.site === false) continue;
    const minimo = produto.quantidadeMinima;
    if (!minimoValido(minimo)) continue;
    if (menor === null || minimo < menor) menor = minimo;
  }
  return menor;
}

// Numero pronto para o texto, no mesmo formato dos outros numeros do site
// (pt-BR, ex.: 1.000). Devolve null quando nao ha minimo valido, pra frase nunca
// sair com "undefined", "NaN" ou "null".
export function formatarMinimo(minimo: number | null | undefined): string | null {
  return minimoValido(minimo) ? minimo.toLocaleString("pt-BR") : null;
}
