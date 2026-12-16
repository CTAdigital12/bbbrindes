"use client";

// Seletor de CORES DE IMPRESSAO (da logo) de UMA faixa de quantidade (feature
// "cores de impressao por faixa", task 9910008). LISTA de opcoes selecionaveis
// (radios nativos num radiogroup), visiveis ao mesmo tempo e com BARRA DE ROLAGEM
// quando passam da altura (max-height + overflow-y). Trocou o antigo dropdown
// (select), que confundia (parecia travado quando clicado): agora as opcoes ficam
// a mostra. Opcoes: 0..max, com o 0 rotulado "Sem impressao"; `valor` = escolha
// atual (0..max, ou o sentinela CROMIA) ou null (ainda nao escolhido -> nenhuma
// marcada). Quando `temCromia`, a opcao "Cromia" (valor CROMIA) entra DEPOIS do
// numero maximo; a Cromia e o numero sao exclusivos (dividem o mesmo `valor`,
// entao escolher um desmarca o outro). Radios nativos com um `name` por grupo =
// acessibilidade de radiogroup de graca (setas navegam, leitor de tela anuncia).
// Componente de apresentacao, SEM estado proprio: a persistencia mora em quem usa
// (na PDP o ProdutoView guarda a escolha por faixa; na /orcamento grava direto no
// carrinho via definirCoresImpressao). Com max <= 0 E sem Cromia nao renderiza
// nada (produto sem impressao configuravel). Classes no design-system.css
// (.impr, .impr-lbl, .impr-list, .impr-opt, .impr-warn, .impr-sm compacto).

import { CROMIA } from "@/lib/cart";

const fmt = (n: number) => n.toLocaleString("pt-BR");

function rotuloOpcao(n: number): string {
  if (n === CROMIA) return "Cromia";
  if (n === 0) return "Sem impressão";
  return `${n} ${n === 1 ? "cor" : "cores"}`;
}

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
  // Versao compacta (lista do /orcamento): rotulo e opcoes menores.
  compacto?: boolean;
  // Base do id para o aria-labelledby e o `name` do grupo de radios. Precisa ser
  // unico por faixa na mesma tela (senao os radios de faixas diferentes viram um
  // grupo so): a PDP usa "impr-pdp-<slot>" e a /orcamento "impr-<item>-<slot>".
  idGrupo?: string;
  // Produto aceita Cromia: adiciona a opcao "Cromia" (valor CROMIA) depois do max.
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
  // `name` do grupo de radios (navegacao por setas fica restrita ao grupo).
  const grupoName = idGrupo ? `${idGrupo}-grp` : undefined;
  return (
    <div className={`impr${compacto ? " impr-sm" : ""}${erro ? " impr-err" : ""}`}>
      <span className="impr-lbl" id={rotuloId}>
        Cores de impressão
        {typeof qtd === "number" && qtd > 0 ? (
          <span> para {fmt(qtd)} unidades</span>
        ) : null}
      </span>
      <div
        className="impr-list"
        role="radiogroup"
        aria-labelledby={rotuloId}
        aria-invalid={erro ? true : undefined}
      >
        {opcoes.map((n) => {
          const selecionado = valor === n;
          return (
            <label key={n} className={`impr-opt${selecionado ? " on" : ""}`}>
              <input
                type="radio"
                className="impr-radio"
                name={grupoName}
                checked={selecionado}
                onChange={() => onEscolher(n)}
                aria-label={rotuloOpcao(n)}
              />
              <span>{rotuloOpcao(n)}</span>
            </label>
          );
        })}
      </div>
      {erro && (
        <div className="impr-warn" role="alert">
          Escolha o número de cores de impressão desta faixa.
        </div>
      )}
    </div>
  );
}
