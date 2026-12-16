"use client";

// Seletor de CORES DE IMPRESSAO (da logo) de UMA faixa de quantidade (feature
// "cores de impressao por faixa", task 9910008). DROPDOWN (select nativo, abre pra
// baixo): opcoes 0..max, com o 0 rotulado "Sem impressao". `valor` = escolha atual
// (0..max, ou o sentinela CROMIA) ou null (ainda nao escolhido -> mostra "Selecione").
// Quando `temCromia`, a opcao "Cromia" (valor CROMIA) entra DEPOIS do numero maximo;
// a Cromia e o numero sao exclusivos (dividem o mesmo `valor`, entao escolher um
// desmarca o outro automaticamente -- de graca num select, so ha um valor). Select
// nativo = acessivel por padrao e picker nativo no mobile. Componente de apresentacao,
// SEM estado proprio: a persistencia mora em quem usa (na PDP o ProdutoView guarda a
// escolha por faixa; na /orcamento grava direto no carrinho via definirCoresImpressao).
// Com max <= 0 E sem Cromia nao renderiza nada (produto sem impressao configuravel).
// Classes no design-system.css (.impr, .impr-lbl, .impr-select-wrap, .impr-select, .impr-warn).

import { CROMIA } from "@/lib/cart";

const fmt = (n: number) => n.toLocaleString("pt-BR");

export function rotuloOpcao(n: number): string {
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
  semRotulo,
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
  // Versao compacta (lista do /orcamento): rotulo e dropdown menores.
  compacto?: boolean;
  // Esconde o <label> interno (ex.: no carrinho, onde a faixa ja tem cabecalho de
  // coluna e o dropdown fica pareado com o campo de quantidade). O select mantem a
  // acessibilidade via aria-label. Default false: mostra o label como sempre.
  semRotulo?: boolean;
  // Base do id para o aria-labelledby (acessibilidade do dropdown).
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
  const selectId = idGrupo ? `${idGrupo}-sel` : undefined;
  // Texto do rotulo tambem como aria-label do select, para quando o <label> visivel
  // fica escondido (semRotulo): o dropdown continua nomeado para leitores de tela.
  const rotuloTexto =
    typeof qtd === "number" && qtd > 0
      ? `Cores de impressão para ${fmt(qtd)} unidades`
      : "Cores de impressão";
  return (
    <div className={`impr${compacto ? " impr-sm" : ""}${erro ? " impr-err" : ""}`}>
      {!semRotulo && (
        <label className="impr-lbl" id={rotuloId} htmlFor={selectId}>
          Cores de impressão
          {typeof qtd === "number" && qtd > 0 ? (
            <span> para {fmt(qtd)} unidades</span>
          ) : null}
        </label>
      )}
      <div className="impr-select-wrap">
        <select
          id={selectId}
          className={`impr-select${valor !== null ? " on" : ""}`}
          value={valor === null ? "" : String(valor)}
          onChange={(e) => onEscolher(Number(e.target.value))}
          aria-labelledby={semRotulo ? undefined : rotuloId}
          aria-label={semRotulo ? rotuloTexto : undefined}
          aria-invalid={erro ? true : undefined}
        >
          <option value="" disabled>
            Selecione
          </option>
          {opcoes.map((n) => (
            <option key={n} value={n}>
              {rotuloOpcao(n)}
            </option>
          ))}
        </select>
      </div>
      {erro && (
        <div className="impr-warn" role="alert">
          Escolha o número de cores de impressão desta faixa.
        </div>
      )}
    </div>
  );
}
