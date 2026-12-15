"use client";

// Seletor de CORES DE IMPRESSAO (da logo) de UMA faixa de quantidade (feature
// "cores de impressao por faixa", task 9910008). Botoes 0..max; o 0 e rotulado
// "Sem impressao". `valor` = escolha atual (0..max, ou o sentinela CROMIA) ou null
// (ainda nao escolhido). Quando `temCromia`, um botao "Cromia" (valor CROMIA) entra
// DEPOIS do numero maximo; a Cromia e o numero sao exclusivos (dividem o mesmo
// `valor`, entao marcar um desmarca o outro automaticamente). Componente de
// apresentacao, SEM estado proprio: a persistencia mora em quem usa (na PDP, o
// ProdutoView guarda a escolha por faixa; na /orcamento, grava direto no carrinho
// via definirCoresImpressao). Com max <= 0 E sem Cromia nao renderiza nada (produto
// sem impressao configuravel); quem usa mostra, se quiser, um texto estatico.
// Classes no design-system.css (.impr, .impr-lbl, .impr-opts, .impr-opt, .impr-warn).

import { CROMIA } from "@/lib/cart";

const fmt = (n: number) => n.toLocaleString("pt-BR");

export default function SeletorCoresImpressao({
  max,
  valor,
  onEscolher,
  qtd,
  erro,
  compacto,
  idGrupo,
  temCromia,
}: {
  max: number;
  valor: number | null;
  onEscolher: (n: number) => void;
  // Quantidade da faixa, so para o rotulo ("para 500 unidades"). Opcional.
  qtd?: number;
  // Marca o grupo como invalido (faixa com quantidade e ainda sem escolha).
  erro?: boolean;
  // Versao compacta (lista do /orcamento): rotulo e botoes menores.
  compacto?: boolean;
  // Base do id para o aria-labelledby (acessibilidade do grupo de botoes).
  idGrupo?: string;
  // Produto aceita Cromia: adiciona o botao "Cromia" (valor CROMIA) depois do max.
  temCromia?: boolean;
}) {
  const maxSeguro = Number.isFinite(max) && max > 0 ? Math.trunc(max) : 0;
  // So esconde quando NAO ha nenhuma opcao configuravel (sem numero de cores e sem
  // Cromia). Produto com Cromia renderiza mesmo com max 0 (opcoes: Sem impressao + Cromia).
  if (maxSeguro <= 0 && !temCromia) return null;
  const opcoes = Array.from({ length: maxSeguro + 1 }, (_, i) => i);
  // "Cromia" entra DEPOIS do numero maximo, como ultima opcao.
  if (temCromia) opcoes.push(CROMIA);
  const rotuloId = idGrupo ? `${idGrupo}-lbl` : undefined;
  return (
    <div className={`impr${compacto ? " impr-sm" : ""}${erro ? " impr-err" : ""}`}>
      <div className="impr-lbl" id={rotuloId}>
        Cores de impressão
        {typeof qtd === "number" && qtd > 0 ? (
          <span> para {fmt(qtd)} unidades</span>
        ) : null}
      </div>
      <div className="impr-opts" role="group" aria-labelledby={rotuloId}>
        {opcoes.map((n) => (
          <button
            key={n}
            type="button"
            className={`impr-opt${n === valor ? " on" : ""}`}
            onClick={() => onEscolher(n)}
            aria-pressed={n === valor}
            aria-label={
              n === CROMIA
                ? "Cromia"
                : n === 0
                  ? "Sem impressão"
                  : `${n} ${n === 1 ? "cor" : "cores"} de impressão`
            }
          >
            {n === CROMIA ? "Cromia" : n === 0 ? "Sem impressão" : n}
          </button>
        ))}
      </div>
      {erro && (
        <div className="impr-warn" role="alert">
          Escolha o número de cores de impressão desta faixa.
        </div>
      )}
    </div>
  );
}
