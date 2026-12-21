"use client";

/* eslint-disable @next/next/no-img-element */

import type { FotoComposta, RetanguloCorpo } from "@/lib/foto-composta";

// Palco da FOTO COMPOSTA da PDP: duas fotos reais empilhadas no lugar do <img>
// unico (ver lib/foto-composta.ts). A foto de TAMPA define o quadro (.comp-in tem a
// proporcao dela) e fica por cima, recortada ate a base da tampa. A foto de CORPO
// (do produto irmao, na cor da garrafa escolhida) fica por baixo, encaixada pelo
// retangulo medido e recortada da base da tampa pra baixo.
//
// A juncao: o recorte e um poligono que acompanha a curva da base da tampa, e a
// camada do corpo sobe um pouco ALEM da linha (SOBREPOSICAO), escondida atras da
// tampa. Assim nao sobra filete claro nem fresta entre as camadas em nenhum zoom.

// Quanto o corpo avanca por baixo da tampa, em % da altura do quadro (2 px em 591).
const SOBREPOSICAO = 0.35;

const n = (v: number) => String(Math.round(v * 1000) / 1000);

// clip-path da camada da TAMPA: tudo que esta ACIMA do contorno. Fora da faixa da
// tampa (antes do 1o e depois do ultimo ponto) a linha segue reta ate a borda.
export function recorteTampa(contorno: FotoComposta["contorno"]): string {
  const pts = contorno.map(([x, y]) => `${n(x)}% ${n(y)}%`).reverse();
  const yEsq = contorno[0][1];
  const yDir = contorno[contorno.length - 1][1];
  return `polygon(0% 0%, 100% 0%, 100% ${n(yDir)}%, ${pts.join(", ")}, 0% ${n(yEsq)}%)`;
}

// clip-path da camada do CORPO: tudo que esta ABAIXO do contorno (menos a
// sobreposicao). O contorno vem em % do quadro da tampa; aqui e convertido pra % da
// caixa da propria foto de corpo, que tem outro tamanho e posicao (ret). As pontas
// passam bem pra fora da caixa de proposito: o corpo nunca e cortado nas laterais
// nem embaixo.
export function recorteCorpo(contorno: FotoComposta["contorno"], ret: RetanguloCorpo): string {
  const [esq, topo, larg, alt] = ret;
  const y = (v: number) => ((v - SOBREPOSICAO - topo) / alt) * 100;
  const x = (v: number) => ((v - esq) / larg) * 100;
  const pts = contorno.map(([px, py]) => `${n(x(px))}% ${n(y(py))}%`);
  const yEsq = n(y(contorno[0][1]));
  const yDir = n(y(contorno[contorno.length - 1][1]));
  return `polygon(-100% ${yEsq}%, ${pts.join(", ")}, 200% ${yDir}%, 200% 200%, -100% 200%)`;
}

type Props = {
  composta: FotoComposta;
  // Foto de tampa (ja resolvida) do slide atual e foto de corpo da garrafa escolhida.
  tampaSrc: string;
  corpoSrc: string;
  ret: RetanguloCorpo;
  alt: string;
  // Recebe o elemento que leva o zoom do palco (mesmo papel do <img id="mimg">).
  refZoom: (el: HTMLElement | null) => void;
  // A foto de corpo nao carregou: a PDP volta pra foto normal daquela cor.
  aoFalharCorpo: () => void;
};

export default function PalcoComposto({
  composta,
  tampaSrc,
  corpoSrc,
  ret,
  alt,
  refZoom,
  aoFalharCorpo,
}: Props) {
  const [esq, topo, larg, altura] = ret;
  return (
    <div className="comp" id="mcomp" ref={refZoom}>
      <div
        className="comp-in"
        style={{ aspectRatio: `${composta.proporcao[0]} / ${composta.proporcao[1]}` }}
      >
        <img
          className="corpo"
          src={corpoSrc}
          alt=""
          aria-hidden="true"
          onError={aoFalharCorpo}
          style={{
            left: `${n(esq)}%`,
            top: `${n(topo)}%`,
            width: `${n(larg)}%`,
            height: `${n(altura)}%`,
            clipPath: recorteCorpo(composta.contorno, ret),
          }}
        />
        {/* Mantem o id do <img> unico (mimg): e a foto "dona" do slide. */}
        <img
          id="mimg"
          className="tampa"
          src={tampaSrc}
          alt={alt}
          style={{ clipPath: recorteTampa(composta.contorno) }}
        />
      </div>
    </div>
  );
}
