"use client";

/* eslint-disable @next/next/no-img-element */

import {
  type CSSProperties,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Produto, VariacaoCor } from "@/lib/types";
import type { FotoComposta } from "@/lib/foto-composta";
import { useCart } from "@/lib/cart";
import { useCartUI } from "@/lib/cart-ui";
import { useNomeCategoria } from "@/lib/categorias-context";
import { WA, nb } from "@/data/home-joy";
import { imgSrc } from "@/lib/asset";
import { hexConhecido } from "@/lib/paleta";
import Icon from "@/components/Icon";
import PalcoComposto from "@/components/PalcoComposto";
import SeletorCoresImpressao from "@/components/SeletorCoresImpressao";
import Link from "next/link";

// PDP (galeria + configurador + barra de compra fixa) espelhando a funcao
// produto() do mockup funcional da Joy, com as classes verbatim do design-system.css
// (.pd, .gal, .thumbs, .stage, .ring, .fl, .pinfo, .sub, .blk, .colors, .step,
// .warn, .buy#buyrow, .assure, .sticky-buy#sbuy). Dado REAL do Payload
// (getProdutoBySlug); cores e imagens de produto.cores / produto.imagens.
//
// Reuniao Joy 25/11 (task 9910008): cabecalho com codigo do site, DOIS seletores
// de cor (base x acessorio), TRES campos de quantidade, sem personalizacao publica,
// e carrossel sem modal (dimensoes e video viram slides da mesma galeria).

const fmt = (n: number) => n.toLocaleString("pt-BR");

// Colunas da grade compacta de swatches (espelha o calculo do mock: ate ~13 por
// linha, equilibrando as linhas quando ha muitas cores).
const gridCols = (n: number) => (n > 9 ? Math.ceil(n / Math.ceil(n / 13)) : n);
// Mesma conta para o CELULAR, com no maximo 9 por linha (9 bolinhas de 28px cabem na
// tela estreita; 10 a 13 numa linha so estouravam a largura da pagina). Com todas as
// cores do cadastro no seletor, os produtos de 11 cores caem aqui. De 14 cores pra
// cima o resultado e o mesmo de gridCols: nada muda.
const gridColsCelular = (n: number) => (n > 9 ? Math.ceil(n / Math.ceil(n / 9)) : n);

// Cor do swatch (bolinha/ponto) de uma cor de produto. A paleta do site (lib/paleta,
// por CODIGO) tem PRIORIDADE: muitos codigos vem com hex vazio no dado e o mapper os
// preenche com um cinza neutro, entao nao da pra confiar so no `hex` (a bolinha saia
// sempre "gelo"). Sem codigo no mapa, vale o hex proprio da cor; por ultimo o que
// vier no dado (o cinza do mapper, pra cor COM foto e sem hex continuar com a
// bolinha neutra de sempre). Puro cosmetico: nao altera o dado que vai pro CRM (o
// item carrega o NOME da cor, nunca o hex).
const corSwatchHex = (cor?: { codigo?: string; hex?: string }): string =>
  (cor && (hexConhecido(cor) ?? cor.hex)) || "";

// BOLINHA PADRAO: toda cor com hex conhecido vira bolinha, tenha foto ou nao (o nome
// fica no title/aria-label e no rotulo do seletor ao selecionar). Cor COM foto segue
// bolinha como sempre foi. O chip com NOME escrito e o ultimo recurso: so pra cor sem
// foto E sem hex nenhum.
const viraBolinha = (cor: VariacaoCor): boolean => !!imgSrc(cor.imagem) || !!hexConhecido(cor);

// Opcoes de um seletor de cor (garrafa ou tampa independente): as bolinhas no grid
// padrao (.colors) e, quando sobra cor sem hex, os chips por nome logo abaixo.
function OpcoesDeCor({
  cores,
  selecionada,
  aoEscolher,
}: {
  cores: VariacaoCor[];
  selecionada: string;
  aoEscolher: (nome: string) => void;
}) {
  const bolinhas = cores.filter(viraBolinha);
  const chips = cores.filter((c) => !viraBolinha(c));
  return (
    <>
      {bolinhas.length > 0 && (
        <div
          className={`colors${bolinhas.length > 9 ? " sm" : ""}`}
          style={
            {
              "--cols": gridCols(bolinhas.length),
              "--cols-m": gridColsCelular(bolinhas.length),
            } as CSSProperties
          }
        >
          {bolinhas.map((c) => (
            <button
              key={c.nome}
              type="button"
              className={c.nome === selecionada ? "on" : ""}
              style={{ background: corSwatchHex(c) }}
              onClick={() => aoEscolher(c.nome)}
              aria-label={c.nome}
              title={c.nome}
              aria-pressed={c.nome === selecionada}
            />
          ))}
        </div>
      )}
      {chips.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {chips.map((c) => (
            <button
              key={c.nome}
              type="button"
              className={`chip${c.nome === selecionada ? " chip-deep" : ""}`}
              onClick={() => aoEscolher(c.nome)}
              aria-pressed={c.nome === selecionada}
            >
              {c.nome}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

// Slide do carrossel da PDP. A galeria entra nesta ordem: fotos (das cores)
// primeiro, depois ambientada, depois dimensoes, depois o video por ultimo.
type Slide =
  | { tipo: "foto"; src: string }
  | { tipo: "ambientada"; src: string }
  | { tipo: "dimensoes"; src: string }
  | { tipo: "video"; embedUrl: string; posterSrc: string };

// Opcao de cor da TAMPA (acessorio) de um produto composto, derivada da cor da
// garrafa selecionada. `espelho` = a tampa igual a garrafa (sempre disponivel);
// as demais sao excecoes liberadas por combinacao cadastrada (com foto propria).
type OpcaoTampa = {
  nome: string;
  hex?: string;
  imagem?: string;
  espelho: boolean;
};

const SELO_SLIDE: Partial<Record<Slide["tipo"], string>> = {
  ambientada: "Ambiente",
  dimensoes: "Medidas",
  video: "Vídeo",
};

export default function ProdutoView({
  produto,
  fotoComposta,
}: {
  produto: Produto;
  // Foto composta (corpo do irmao + tampa do produto), so nos 10 squeezes/cantis
  // Green Fibras medidos. Vem do build (page.tsx); ausente = PDP como sempre foi.
  fotoComposta?: FotoComposta;
}) {
  const { adicionar } = useCart();
  const { abrir } = useCartUI();
  const nomeCategoria = useNomeCategoria();

  const imagens = useMemo(() => produto.imagens ?? [], [produto.imagens]);

  // Bloco BASE = produto.cores (nao migra). Bloco ACESSORIO = variacao.acessorio
  // do backend; so aparece quando esta ligado (naoPreencher = false) E tem cores.
  // Em PROD a maioria vem sem acessorio (o editor de 2 blocos ainda nao mergeou):
  // nesse caso a PDP mostra 1 seletor.
  const baseCores = useMemo(() => produto.cores ?? [], [produto.cores]);
  const baseNaoPreencher = produto.variacao?.base?.naoPreencher ?? false;
  const rotuloBase = produto.variacao?.base?.rotulo || "Cor";
  const acessorioBloco = produto.variacao?.acessorio;
  const acessorioCores = useMemo(() => acessorioBloco?.cores ?? [], [acessorioBloco]);
  // Produto COMPOSTO (tem tampa) = o bloco acessorio esta ligado (naoPreencher =
  // false). Nao depende mais de haver cores de acessorio proprias: a tampa espelha
  // a garrafa, entao mesmo sem cor propria o seletor da tampa aparece com a cor da
  // garrafa (decisao Fabio 15/12). Produto antigo/simples tem acessorio.naoPreencher
  // = true (default do mapper) e segue com 1 seletor so.
  const temAcessorio = !!acessorioBloco && !acessorioBloco.naoPreencher;
  const rotuloAcessorio = acessorioBloco?.rotulo || "Cor";
  // Excecoes de cor da tampa (garrafa X + tampa Y != X, cada uma com imagem).
  // Vem do backend em variacao.combinacoes; o espelho (X,X) NAO vem (e implicito).
  const combinacoes = useMemo(() => produto.variacao?.combinacoes ?? [], [produto.variacao]);

  // TAMPA INDEPENDENTE: alguns compostos tem corpo e tampa em paletas de cor
  // DIFERENTES e independentes (ex.: Squeeze 113GC = corpo em 17 cores padrao
  // 02..18 + tampa em 6 Green Fibras 52..57). Nesses, a tampa NAO espelha a garrafa:
  // sao dois seletores soltos, cada um com suas cores. Detecta pela paleta: os
  // conjuntos de CODIGO da base e do acessorio sao DISJUNTOS. Quando as paletas sao
  // iguais/sobrepostas (ex.: 305GC, base e tampa nas mesmas Green Fibras), segue o
  // ESPELHO atual. Fallback seguro: se faltar codigo em QUALQUER cor (dado legado),
  // trata como espelho pra nao quebrar os produtos de paleta identica.
  const tampaIndependente = useMemo(() => {
    if (!temAcessorio || acessorioCores.length === 0 || baseCores.length === 0) return false;
    const codsBase = baseCores.map((c) => c.codigo).filter((c): c is string => !!c);
    const codsAcess = acessorioCores.map((c) => c.codigo).filter((c): c is string => !!c);
    if (codsBase.length !== baseCores.length || codsAcess.length !== acessorioCores.length)
      return false;
    const setBase = new Set(codsBase);
    return !codsAcess.some((c) => setBase.has(c));
  }, [temAcessorio, baseCores, acessorioCores]);

  // Cores COM foto vinculada (cores[].imagem com URL utilizavel, testada pelo mesmo
  // imgSrc da galeria). NAO filtram mais o seletor (ver baseCoresSelecao): servem pra
  // abrir a pagina numa cor que tem foto, pra ligar miniatura e cor, e pra legenda
  // saber quando a foto do palco e de OUTRA cor.
  const baseCoresComFoto = useMemo(
    () => baseCores.filter((c) => !!imgSrc(c.imagem)),
    [baseCores],
  );
  const acessorioCoresComFoto = useMemo(
    () => acessorioCores.filter((c) => !!imgSrc(c.imagem)),
    [acessorioCores],
  );
  // A base e SELECIONAVEL quando o bloco esta ligado (naoPreencher = false) E tem
  // cores. Nesse caso o cliente PRECISA escolher a cor da garrafa, mesmo que as
  // cores nao tenham foto: antes, com base ligada sem foto, o seletor sumia e o
  // item ia pro CRM com corBase null (e o RPA derrubava o pedido). A cor unica
  // (naoPreencher = true) continua sem seletor.
  const baseSelecionavel = !baseNaoPreencher && baseCores.length > 0;
  // Cores oferecidas no seletor da base: TODAS as do cadastro, na ordem do cadastro,
  // tenham foto ou nao (decisao de 21/12: o cadastro espelha a planilha mestra; a
  // foto a equipe do cliente vincula depois). Cor com foto troca a imagem ao clicar;
  // cor sem foto so muda a escolha, e a legenda abaixo da foto avisa que a imagem e
  // ilustrativa (ver baseSemFoto). Nada de imagem montada. Base nao selecionavel =
  // lista vazia. lib/quickAdd.ts ESPELHA esta regra pro card do catalogo: mudou
  // aqui, muda la.
  const baseCoresSelecao = useMemo(
    () => (baseSelecionavel ? baseCores : []),
    [baseSelecionavel, baseCores],
  );

  // Cores oferecidas no seletor da TAMPA quando ela e independente (ver
  // tampaIndependente): TODAS as cores do bloco acessorio (nao o espelho), na ordem
  // do cadastro, com foto ou nao, coerente com o seletor da base. Vazio quando a
  // tampa espelha a garrafa (caminho atual via opcoesTampa, inalterado).
  const acessorioCoresSelecao = useMemo(
    () => (tampaIndependente ? acessorioCores : []),
    [tampaIndependente, acessorioCores],
  );

  // Quantidade minima do pedido: vem do Payload por produto (quantidadeMinima),
  // com fallback em 100 para produtos sem o campo (edge de cadastro).
  const minQtd = produto.quantidadeMinima ?? 100;

  // Numero maximo de cores de impressao (da logo) que o produto aceita. 0 (ou
  // campo ausente no backend) = sem impressao configuravel: o seletor por faixa
  // nao aparece e nada trava (a unica opcao seria "Sem impressao").
  const coresMax = produto.coresImpressaoMax ?? 0;
  // Produto aceita Cromia (policromia): flag do backend. Quando ligado, o seletor
  // mostra a opcao "Cromia" depois do numero maximo de cores.
  const temCromia = !!produto.temCromia;
  // Tem impressao configuravel quando aceita numero de cores (coresMax >= 1) OU
  // Cromia. Define se o seletor por faixa aparece e se a escolha e obrigatoria.
  // Um produto so com Cromia (coresMax 0 + temCromia) tambem entra aqui.
  const temImpressao = coresMax >= 1 || temCromia;

  // Video da linha (YouTube): converte a URL de watch em embed.
  const ytId = produto.videoUrl?.match(/[?&]v=([\w-]+)/)?.[1];
  const embedUrl = ytId ? `https://www.youtube.com/embed/${ytId}` : null;

  // Monta o carrossel unico (ordem da Joy): fotos das cores primeiro, depois as
  // demais fotos da galeria, depois ambientada, dimensoes e o video por ultimo.
  // Tudo deduplicado por src. As fotos de cor (cores[].imagem) vem de um upload
  // diferente de `imagens`, por isso entram explicitamente (e preservam a troca
  // de foto ao clicar na cor: cada cor com foto vira um slide do carrossel).
  const slides = useMemo<Slide[]>(() => {
    const out: Slide[] = [];
    const vistos = new Set<string>();
    const addFoto = (raw?: string) => {
      const r = imgSrc(raw);
      if (r && !vistos.has(r)) {
        vistos.add(r);
        out.push({ tipo: "foto", src: r });
      }
    };
    for (const c of baseCores) addFoto(c.imagem);
    // Fotos das cores de ACESSORIO entram como slides, espelhando a base. addFoto
    // deduplica por src: foto que ja veio da base (ou da galeria) nao duplica slide.
    // Produto base-only nao tem cor de acessorio: este loop nao adiciona nada.
    for (const c of acessorioCores) addFoto(c.imagem);
    // Fotos das COMBINACOES (excecoes de tampa): cada excecao liberada troca a foto
    // principal ao ser escolhida, entao a imagem dela precisa ser um slide do carrossel.
    for (const comb of combinacoes) addFoto(comb.imagem);
    for (const src of imagens) addFoto(src);
    const amb = imgSrc(produto.imagemAmbientada);
    if (amb && !vistos.has(amb)) {
      vistos.add(amb);
      out.push({ tipo: "ambientada", src: amb });
    }
    const dim = imgSrc(produto.imagemDimensoes);
    if (dim && !vistos.has(dim)) {
      vistos.add(dim);
      out.push({ tipo: "dimensoes", src: dim });
    }
    const primeiraFoto = out.find((s) => s.tipo === "foto");
    if (embedUrl) {
      out.push({
        tipo: "video",
        embedUrl,
        posterSrc: primeiraFoto && primeiraFoto.tipo === "foto" ? primeiraFoto.src : "",
      });
    }
    return out;
  }, [baseCores, acessorioCores, combinacoes, imagens, produto.imagemAmbientada, produto.imagemDimensoes, embedUrl]);

  // Mapa src-resolvida -> indice do slide de foto, para navegar o carrossel ate a
  // foto de uma cor/combinacao ao escolhe-la (base, espelho ou excecao de tampa).
  const slideDaFotoSrc = useMemo(() => {
    const m = new Map<string, number>();
    slides.forEach((s, i) => {
      if (s.tipo === "foto") m.set(s.src, i);
    });
    return m;
  }, [slides]);

  // Selecao inicial cai na 1a cor COM foto, nao na 1a cor do cadastro (que pode
  // estar sem foto): assim a pagina abre com foto e cor coerentes.
  // Selecao inicial da garrafa: 1a cor base COM foto se houver; senao, com a base
  // selecionavel (ligada + com cores), a 1a cor da base mesmo sem foto, pra nunca
  // abrir sem cor de garrafa (corBase null). Base nao selecionavel fica "".
  const [corBaseNome, setCorBaseNome] = useState(
    baseCoresComFoto[0]?.nome ?? (baseSelecionavel ? baseCores[0]?.nome : undefined) ?? "",
  );
  // Tampa (acessorio) ESPELHA a garrafa por padrao: comeca na MESMA cor da base.
  // Fallback na 1a cor de acessorio com foto so pro caso raro de produto sem cor
  // base com foto (ex.: 110G), em que a legenda/abertura se apoia no acessorio.
  // TAMPA INDEPENDENTE: comeca na 1a cor da PROPRIA tampa (prioriza com foto), nunca
  // numa cor da garrafa (paletas disjuntas), ja que os seletores sao soltos.
  const [corAcessorioNome, setCorAcessorioNome] = useState(
    tampaIndependente
      ? acessorioCoresComFoto[0]?.nome ?? acessorioCores[0]?.nome ?? ""
      : baseCoresComFoto[0]?.nome ??
        (baseSelecionavel ? baseCores[0]?.nome : undefined) ??
        acessorioCoresComFoto[0]?.nome ??
        "",
  );
  // A PDP abre JA na foto da 1a cor base com foto (a bolinha que nasce
  // selecionada), nao num slide generico. Inicializador preguicoso: roda uma vez,
  // espelha o slideDaFotoSrc.get(src) do clique manual e nao reposiciona o slide
  // depois (nao entra em loop nem atropela clique do usuario). Sem cor base com
  // foto, tenta a 1a cor de acessorio com foto (110G); senao cai no slide 0.
  const [slideIdx, setSlideIdx] = useState(() => {
    const base = baseCoresComFoto[0];
    const idxBase = base ? slideDaFotoSrc.get(imgSrc(base.imagem)) : undefined;
    if (typeof idxBase === "number") return idxBase;
    const acess = acessorioCoresComFoto[0];
    const idxAcess = acess ? slideDaFotoSrc.get(imgSrc(acess.imagem)) : undefined;
    return typeof idxAcess === "number" ? idxAcess : 0;
  });

  // Opcoes de cor da TAMPA para a garrafa (cor base) selecionada X:
  //  - ESPELHO (X,X): sempre disponivel, usa hex e foto da propria cor base X;
  //  - EXCECOES (X,Y): cada combinacao com corBase == X e imagem presente, usando
  //    corAcessorio/hex/imagem da combinacao.
  // Cores de tampa que nao sejam o espelho nem uma excecao-com-foto NAO aparecem.
  // Recalcula quando a garrafa muda (as excecoes sao por cor de garrafa).
  const opcoesTampa = useMemo<OpcaoTampa[]>(() => {
    if (!temAcessorio) return [];
    const corBaseSel = baseCores.find((c) => c.nome === corBaseNome);
    if (!corBaseSel) return [];
    const out: OpcaoTampa[] = [
      { nome: corBaseSel.nome, hex: corBaseSel.hex, imagem: corBaseSel.imagem, espelho: true },
    ];
    for (const comb of combinacoes) {
      if (comb.corBase !== corBaseNome) continue;
      // Excecao so entra com foto cadastrada (sem imagem nao vira swatch).
      if (!imgSrc(comb.imagem)) continue;
      // Uma "excecao" igual a propria garrafa ja e o espelho: nao duplica.
      if (comb.corAcessorio === corBaseSel.nome) continue;
      out.push({ nome: comb.corAcessorio, hex: comb.hex, imagem: comb.imagem, espelho: false });
    }
    return out;
  }, [temAcessorio, baseCores, corBaseNome, combinacoes]);
  // Quantidades como strings para suportar campos opcionais vazios e a formatacao
  // de milhar ao sair do campo. A 1a inicia com o minimo; as outras vazias.
  const [qtdsStr, setQtdsStr] = useState<string[]>([fmt(minQtd), "", ""]);
  const [erroQtd, setErroQtd] = useState<boolean[]>([false, false, false]);
  // Escolha de cores de impressao POR FAIXA (slot 0..2), alinhada aos campos de
  // quantidade. null = ainda nao escolhido. `erroCor` marca a faixa com quantidade
  // que ficou sem escolha ao tentar adicionar.
  const [coresImpr, setCoresImpr] = useState<(number | null)[]>([null, null, null]);
  const [erroCor, setErroCor] = useState<boolean[]>([false, false, false]);
  const [sbOn, setSbOn] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  // Fotos de corpo (do irmao) que falharam ao carregar: a composicao daquela cor
  // desliga e a PDP volta pra foto normal.
  const [corposFalhos, setCorposFalhos] = useState<string[]>([]);

  const stageRef = useRef<HTMLDivElement>(null);
  // Elemento que recebe o zoom do palco: o <img id="mimg"> ou, na foto composta, o
  // conjunto das duas camadas (#mcomp).
  const zoomRef = useRef<HTMLElement | null>(null);
  const refZoom = useCallback((el: HTMLElement | null) => {
    zoomRef.current = el;
  }, []);
  const corposPreCarregados = useRef(false);
  const buyRef = useRef<HTMLDivElement>(null);
  const baseSelRef = useRef<HTMLDivElement>(null);
  const qinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quantidades numericas derivadas das strings (digitos apenas).
  const qtdsNum = qtdsStr.map((s) => parseInt(s.replace(/\D/g, ""), 10) || 0);
  // Avisa quando a 1a esta abaixo do minimo, ou quando alguma opcional preenchida
  // ficou abaixo do minimo.
  const abaixoDoMinimo =
    qtdsNum[0] < minQtd || qtdsNum.slice(1).some((n) => n > 0 && n < minQtd);

  const slideAtual = slides[slideIdx];
  // Classe do palco por tipo de slide (espelha o data-t do mock).
  const stageTipoClass =
    slideAtual?.tipo === "video"
      ? " vid"
      : slideAtual?.tipo === "ambientada"
        ? " amb"
        : slideAtual?.tipo === "dimensoes"
          ? " dim"
          : "";
  const seloAtual = slideAtual ? SELO_SLIDE[slideAtual.tipo] : undefined;

  // FOTO COMPOSTA: vale quando o slide atual e uma foto de TAMPA medida E existe foto
  // de corpo (do irmao) pra cor de garrafa escolhida. Ai o palco mostra as duas fotos
  // em camadas (garrafa na cor escolhida + a tampa do slide). Faltou qualquer uma das
  // duas, ou a foto de corpo falhou ao carregar: cai no <img> unico de sempre.
  const tampasCompostas = useMemo(
    () => new Set((fotoComposta?.tampas ?? []).map((t) => imgSrc(t))),
    [fotoComposta],
  );
  const slideFotoSrc = slideAtual?.tipo === "foto" ? slideAtual.src : "";
  const slideEhTampaComposta = !!slideFotoSrc && tampasCompostas.has(slideFotoSrc);
  const corpoDaCor = (nome: string) =>
    fotoComposta && Object.prototype.hasOwnProperty.call(fotoComposta.corpos, nome)
      ? fotoComposta.corpos[nome]
      : undefined;
  const corpoComposto =
    tampaIndependente && slideEhTampaComposta ? corpoDaCor(corBaseNome) : undefined;
  const corpoCompostoSrc = corpoComposto ? imgSrc(corpoComposto.src) : "";
  const compostaAtiva =
    !!fotoComposta &&
    !!corpoComposto &&
    !!corpoCompostoSrc &&
    !corposFalhos.includes(corpoCompostoSrc);

  // LEGENDA DUPLA (tampa independente): diz, parte por parte, se a foto do palco
  // mostra a cor escolhida. A garrafa aparece quando a foto e composta ou e a foto da
  // propria cor de garrafa; a tampa, quando o slide e a foto da cor de tampa
  // escolhida. Parte com UMA cor so nao tem o que errar (toda foto do produto e
  // daquela cor). So avisa em slide de FOTO: ambientada, medidas e video ja tem selo.
  const fotoBaseSel = imgSrc(baseCores.find((c) => c.nome === corBaseNome)?.imagem);
  const fotoAcessorioSel = imgSrc(
    acessorioCores.find((c) => c.nome === corAcessorioNome)?.imagem,
  );
  const baseNaFoto =
    compostaAtiva || baseCores.length === 1 || (!!fotoBaseSel && slideFotoSrc === fotoBaseSel);
  const acessorioNaFoto =
    acessorioCores.length === 1 || (!!fotoAcessorioSel && slideFotoSrc === fotoAcessorioSel);
  const baseForaDaFoto = !!slideFotoSrc && !baseNaFoto;
  const acessorioForaDaFoto = !!slideFotoSrc && !acessorioNaFoto;

  // LEGENDA SIMPLES (um seletor, ou tampa espelho) com cor escolhida SEM foto: o
  // palco segue numa foto real que nao e a da cor escolhida, entao a legenda avisa.
  //  - baseSemFoto: a cor escolhida nao tem foto vinculada (e ha mais de uma cor: com
  //    uma so nao ha o que confundir, toda foto do produto e daquela cor);
  //  - notaFotoIlustrativa: o palco esta numa FOTO (ambientada, medidas e video ja tem
  //    selo proprio);
  //  - seloForaDaFoto: so quando da pra AFIRMAR que a cor nao esta na foto, ou seja, o
  //    palco mostra a foto vinculada a OUTRA cor. Em foto de galeria sem cor vinculada
  //    nao da pra saber o que aparece nela: fica so a nota.
  // Cor escolhida COM foto nao muda nada (nem navegando o carrossel pelas setas).
  const baseSemFoto =
    baseSelecionavel && !!corBaseNome && baseCores.length > 1 && !fotoBaseSel;
  const notaFotoIlustrativa = baseSemFoto && !!slideFotoSrc;
  const seloForaDaFoto =
    notaFotoIlustrativa &&
    baseCoresComFoto.some((c) => c.nome !== corBaseNome && imgSrc(c.imagem) === slideFotoSrc);

  // Flags da estante (.fl): Novo (lancamento), Livre de BPA (selo/atoxidade),
  // Uso permanente e Reciclavel. Espelha o bloco .fl do produto() do mockup.
  const novo = (produto.destaques ?? []).includes("lancamento");
  const livreBpa =
    (produto.detalhe?.selos ?? []).some((s) => /bpa/i.test(s)) ||
    (produto.tags ?? []).some((t) => /bpa/i.test(t));

  const mainSrc = slides.find((s) => s.tipo === "foto")?.src ?? "";
  const corHex = corSwatchHex(baseCores.find((c) => c.nome === corBaseNome) ?? baseCoresComFoto[0]);
  // Legenda simples da cor da base. Cor escolhida COM foto: a de sempre (bolinha,
  // rotulo e nome). Cor escolhida SEM foto: ganha o selo (quando cabe) e a nota; a
  // classe .aviso so deixa a nota cair pra linha de baixo.
  const legendaBase = (
    <div className={`corcap${notaFotoIlustrativa ? " aviso" : ""}`} aria-live="polite">
      <span className="dot" style={{ background: corHex }} />
      <span className="k">{rotuloBase}</span>
      <span className="v">{corBaseNome}</span>
      {seloForaDaFoto && <span className="fora">não aparece na foto</span>}
      {notaFotoIlustrativa && (
        <div className="nota">Foto ilustrativa. O pedido segue com as cores escolhidas.</div>
      )}
    </div>
  );
  // Hex da tampa selecionada. TAMPA INDEPENDENTE: usa o swatch da propria cor de
  // acessorio (paleta oficial ou hex proprio). ESPELHO (inalterado): 1o pela opcao
  // de tampa (espelho ou excecao), fallback nas cores de acessorio pro caso-legenda
  // sem cor base com foto (110G).
  const corAcessorioHex = tampaIndependente
    ? corSwatchHex(
        acessorioCores.find((c) => c.nome === corAcessorioNome) ?? acessorioCoresComFoto[0],
      )
    : opcoesTampa.find((o) => o.nome === corAcessorioNome)?.hex ??
      (acessorioCores.find((c) => c.nome === corAcessorioNome) ?? acessorioCoresComFoto[0])?.hex;
  const waText = `${WA}?text=${encodeURIComponent("Olá! Quero um orçamento de " + produto.nome)}`;

  const temDimensoes = slides.some((s) => s.tipo === "dimensoes");

  // Barra de compra fixa: aparece quando o #buyrow sai da viewport por cima
  // (IntersectionObserver), como o after()/sbObs do mockup. body.sb-on sobe o
  // WhatsApp flutuante (regra ja no design-system.css).
  useEffect(() => {
    const alvo = buyRef.current;
    if (!alvo || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([e]) => setSbOn(!e.isIntersecting && e.boundingClientRect.top < 0),
      { threshold: 0 },
    );
    obs.observe(alvo);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sb-on", sbOn);
    return () => document.body.classList.remove("sb-on");
  }, [sbOn]);

  function toast(msg: string) {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 2600);
  }

  // Zoom no mousemove sobre a .stage (scale 1.6 com origem no cursor), igual ao
  // mockup. Nao aplica em slide de video. Mexe direto no style do elemento do palco
  // via ref: o <img> ou, na foto composta, o conjunto das duas camadas (ampliam juntas).
  function aoMover(e: MouseEvent<HTMLDivElement>) {
    // Zoom so nas fotos de produto (ambientada/dimensoes/video nao ampliam, como no mock).
    if (slideAtual?.tipo !== "foto") return;
    const st = stageRef.current;
    const im = zoomRef.current;
    if (!st || !im) return;
    const r = st.getBoundingClientRect();
    im.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    im.style.transform = "scale(1.6)";
  }
  function aoSair() {
    if (zoomRef.current) zoomRef.current.style.transform = "";
  }

  // Navega ate um slide (dimensoes/video) no mesmo carrossel; no mobile leva o
  // palco a vista. Substitui os modais antigos.
  function irParaSlide(pred: (s: Slide) => boolean) {
    const idx = slides.findIndex(pred);
    if (idx < 0) return;
    setSlideIdx(idx);
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // Setas do carrossel: anda um slide para tras/frente (circular), como no mock.
  function passoSlide(d: number) {
    if (slides.length < 2) return;
    setSlideIdx((i) => (i + d + slides.length) % slides.length);
  }

  // Navega o carrossel ate o slide da foto `raw` (crua), se ela existir como slide.
  function irParaFoto(raw?: string) {
    const cs = imgSrc(raw);
    if (!cs) return;
    const idx = slideDaFotoSrc.get(cs);
    if (typeof idx === "number") setSlideIdx(idx);
  }

  function escolherCorBase(nome: string) {
    setCorBaseNome(nome);
    // No ESPELHO, ao trocar a garrafa a tampa acompanha (volta a mesma cor da nova
    // garrafa). Na TAMPA INDEPENDENTE as paletas sao disjuntas: escolher a garrafa
    // NAO mexe na tampa (os seletores sao soltos).
    if (!tampaIndependente) setCorAcessorioNome(nome);
    // Clicar numa cor com foto propria navega ate o slide daquela cor no carrossel.
    const base = baseCores.find((c) => c.nome === nome);
    irParaFoto(base?.imagem);
    // FOTO COMPOSTA: a garrafa nao tem foto propria, quem mostra a cor e a composicao
    // em cima da foto da tampa. Se o palco esta em outro slide (medidas, video, foto
    // extra), volta pra foto da tampa escolhida pra cor nova aparecer.
    if (tampaIndependente && corpoDaCor(nome) && !slideEhTampaComposta) {
      irParaFoto(acessorioCores.find((c) => c.nome === corAcessorioNome)?.imagem);
    }
  }

  // Baixa as fotos de corpo (do irmao) em segundo plano na 1a vez que o cliente chega
  // no seletor da garrafa, pra troca de cor na foto composta sair sem espera.
  function preCarregarCorpos() {
    if (corposPreCarregados.current || !fotoComposta) return;
    corposPreCarregados.current = true;
    for (const corpo of Object.values(fotoComposta.corpos)) {
      const im = new Image();
      im.src = imgSrc(corpo.src);
    }
  }

  function escolherCorAcessorio(nome: string) {
    setCorAcessorioNome(nome);
    // Navega ate a foto da tampa escolhida. TAMPA INDEPENDENTE: foto da propria cor
    // de acessorio. ESPELHO: espelho usa a foto da cor base e a excecao usa a da
    // combinacao (ambas estao no carrossel, via slideDaFotoSrc).
    const imagem = tampaIndependente
      ? acessorioCores.find((c) => c.nome === nome)?.imagem
      : opcoesTampa.find((o) => o.nome === nome)?.imagem;
    irParaFoto(imagem);
  }

  // Clique numa MINIATURA da galeria: alem de navegar o carrossel, conecta a foto
  // a cor (mesmo comportamento da bolinha). Foto de cor base seleciona a cor base
  // (a tampa espelha). Foto de uma combinacao (excecao de tampa) seleciona a cor
  // base E a cor da tampa daquela combinacao. Foto que nao e de cor (galeria extra,
  // ambientada, dimensoes, video) nao mexe na cor. Retorna true se casou com uma
  // cor (nesse caso a selecao ja navegou o carrossel ate a foto certa).
  function selecionarCorPelaFoto(src: string): boolean {
    const base = baseCoresComFoto.find((c) => imgSrc(c.imagem) === src);
    if (base) {
      escolherCorBase(base.nome);
      return true;
    }
    if (temAcessorio) {
      // TAMPA INDEPENDENTE: foto de uma cor de tampa seleciona ESSA cor de tampa, sem
      // mexer na garrafa (paletas disjuntas). As cores de garrafa desses produtos nao
      // tem foto, entao o ramo da base acima nunca casa aqui.
      if (tampaIndependente) {
        const acc = acessorioCoresComFoto.find((c) => imgSrc(c.imagem) === src);
        if (acc) {
          escolherCorAcessorio(acc.nome);
          return true;
        }
        return false;
      }
      // ESPELHO (inalterado): foto de uma combinacao seleciona a garrafa E a tampa
      // daquela combinacao (excecao de cor de tampa).
      const comb = combinacoes.find((cb) => imgSrc(cb.imagem) === src);
      if (comb) {
        setCorBaseNome(comb.corBase);
        setCorAcessorioNome(comb.corAcessorio);
        irParaFoto(comb.imagem);
        return true;
      }
    }
    return false;
  }

  // Trava sequencial das faixas de quantidade: a pessoa so pode informar a PROXIMA
  // faixa depois de escolher as cores de impressao da faixa anterior que ja tem
  // quantidade. "Sem impressao" (0) e "Cromia" contam como escolha e liberam. Sem
  // impressao configuravel (!temImpressao) nada trava.
  // faixaPendente: menor slot com quantidade valida (>= minimo) e ainda sem escolha
  // de cor (coresImpr === null); -1 quando nao ha pendencia.
  function faixaPendente(): number {
    if (!temImpressao) return -1;
    for (let s = 0; s < qtdsNum.length; s++) {
      if (qtdsNum[s] >= minQtd && coresImpr[s] === null) return s;
    }
    return -1;
  }
  // Uma faixa esta bloqueada quando vem DEPOIS da faixa pendente.
  function faixaBloqueada(slot: number): boolean {
    const p = faixaPendente();
    return p !== -1 && slot > p;
  }
  // Alerta reusando o padrao existente: toast + marca erroCor na faixa pendente
  // (para o SeletorCoresImpressao dela acender o aviso inline).
  function alertarFaixaAnterior() {
    const p = faixaPendente();
    toast(
      "Escolha as cores de impressão da faixa anterior antes de informar a próxima quantidade",
    );
    if (p !== -1) setErroCor((a) => a.map((x, i) => (i === p ? true : x)));
  }

  function setSlotDigitos(slot: number, v: string) {
    // Faixa travada: nao altera a quantidade e avisa para escolher as cores da anterior.
    if (faixaBloqueada(slot)) {
      alertarFaixaAnterior();
      return;
    }
    setQtdsStr((a) => a.map((x, i) => (i === slot ? v.replace(/\D/g, "") : x)));
  }
  function aoFocarSlot(slot: number) {
    // Faixa travada: devolve o foco para a faixa pendente e avisa (o input nao usa
    // `disabled`, entao o foco dispara aqui e o alerta aparece).
    if (faixaBloqueada(slot)) {
      const p = faixaPendente();
      alertarFaixaAnterior();
      if (p !== -1) qinRefs.current[p]?.focus();
      return;
    }
    // Ao focar o campo, edita so com digitos (tira a formatacao de milhar).
    setQtdsStr((a) => a.map((x, i) => (i === slot ? x.replace(/\D/g, "") : x)));
  }

  function escolherCoresImpr(slot: number, n: number) {
    setCoresImpr((a) => a.map((x, i) => (i === slot ? n : x)));
    setErroCor((a) => (a[slot] ? a.map((x, i) => (i === slot ? false : x)) : a));
  }
  function aoSairSlot(slot: number) {
    // Formata o milhar ao sair do campo.
    setQtdsStr((a) =>
      a.map((x, i) => {
        if (i !== slot) return x;
        const n = parseInt(x.replace(/\D/g, ""), 10);
        return Number.isFinite(n) && n > 0 ? fmt(n) : "";
      }),
    );
  }

  function aoAdicionar() {
    // Cor da garrafa (base) OBRIGATORIA quando a base esta ligada e tem cores (com
    // ou sem foto). Cinto e suspensorio: com a pre-selecao acima isto raramente
    // dispara, mas garante que o item NUNCA entre no carrinho com corBase vazio
    // (corBase null derrubava o pedido inteiro no CRM). Produto de cor unica
    // (baseNaoPreencher) ou sem cores de base nao exige nada.
    if (baseSelecionavel && !corBaseNome) {
      baseSelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast(`Escolha a ${rotuloBase.toLowerCase()}`);
      return;
    }
    // 1o obrigatorio e >= minimo; 2o/3o opcionais mas, se preenchidos, >= minimo.
    const erros = qtdsNum.map((n, i) =>
      i === 0 ? n < minQtd : n > 0 && n < minQtd,
    );
    if (erros.some(Boolean)) {
      setErroQtd(erros);
      const primeiro = erros.findIndex(Boolean);
      qinRefs.current[primeiro]?.focus();
      toast(`O pedido mínimo é de ${fmt(minQtd)} unidades`);
      return;
    }
    setErroQtd([false, false, false]);

    // Cada faixa com quantidade valida PRECISA de uma escolha de cores de impressao
    // (0 = "sem impressao" e Cromia valem, mas tem que ser escolhidos; nao pode ficar
    // null). So exige quando o produto tem impressao configuravel (numero de cores OU
    // Cromia); sem nada disso a unica opcao seria "sem impressao" e nada trava. A trava
    // obrigatoria tambem roda na /orcamento; aqui so evita que o item entre sem a escolha.
    if (temImpressao) {
      const errosCor = qtdsNum.map((n, i) => n >= minQtd && coresImpr[i] === null);
      if (errosCor.some(Boolean)) {
        setErroCor(errosCor);
        const primeiro = errosCor.findIndex(Boolean);
        qinRefs.current[primeiro]?.focus();
        toast("Escolha o número de cores de impressão de cada faixa");
        return;
      }
    }
    setErroCor([false, false, false]);

    const qtds = qtdsNum.filter((n) => n >= minQtd);
    // coresImpressao alinhado a `qtds` (mesmo filtro das quantidades): sem impressao
    // configuravel a escolha vira 0 ("sem impressao") em todas as faixas; senao usa a
    // escolha feita (um numero 0..max ou o sentinela CROMIA).
    const coresImpressao = qtdsNum
      .map((n, slot) => ({ n, slot }))
      .filter(({ n }) => n >= minQtd)
      .map(({ slot }) => (temImpressao ? coresImpr[slot] : 0));
    const corSel = baseCores.find((c) => c.nome === corBaseNome);
    // Foto do item no orcamento. TAMPA INDEPENDENTE: a garrafa nao tem foto, entao
    // usa a foto da cor de TAMPA escolhida (fallback na garrafa e na 1a da galeria).
    // ESPELHO (inalterado): quando a tampa e uma EXCECAO (cor != garrafa), usa a foto
    // da combinacao; no espelho usa a foto da cor base. Cai na 1a da galeria.
    let imagemItem: string | undefined;
    if (temAcessorio && tampaIndependente) {
      const accSel = acessorioCores.find((c) => c.nome === corAcessorioNome);
      imagemItem = accSel?.imagem || corSel?.imagem || imagens[0];
    } else {
      const opcTampaSel = temAcessorio
        ? opcoesTampa.find((o) => o.nome === corAcessorioNome)
        : undefined;
      imagemItem =
        (opcTampaSel && !opcTampaSel.espelho ? opcTampaSel.imagem : corSel?.imagem) || imagens[0];
    }
    adicionar({
      produtoSlug: produto.slug,
      nome: produto.nome,
      corBase: corBaseNome || undefined,
      // No espelho corAcessorioNome == corBaseNome, entao corAcessorio = corBase (a
      // cor da tampa SEMPRE acompanha o item, mesmo igual a garrafa).
      corAcessorio: temAcessorio ? corAcessorioNome || undefined : undefined,
      rotuloBase: produto.variacao?.base?.rotulo || undefined,
      rotuloAcessorio: temAcessorio ? acessorioBloco?.rotulo || undefined : undefined,
      qtds,
      // Carrega o minimo do produto no item, pra validacao por produto na /orcamento.
      quantidadeMinima: minQtd,
      // Escolha de cores de impressao por faixa + o maximo do produto (pra editar/
      // validar na /orcamento).
      coresImpressao,
      coresImpressaoMax: coresMax,
      // Flag de Cromia do produto: a /orcamento precisa dela pra manter o sentinela
      // CROMIA (o normalizarItem so o preserva quando o item tem temCromia).
      temCromia,
      // imagem crua (o display resolve via imgSrc): foto da cor/combinacao ou a 1a.
      imagem: imagemItem,
      codigoSite: produto.codigoSite,
    });
    abrir();
    toast("Adicionado ao orçamento");
  }

  // Resumo de cor para a barra fixa (base + acessorio). No espelho (tampa = garrafa)
  // a cor da tampa repetiria a da garrafa: nesse caso mostra so a cor base.
  const corSticky = [
    corBaseNome,
    temAcessorio && corAcessorioNome && corAcessorioNome !== corBaseNome ? corAcessorioNome : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const qtdSticky = qtdsNum[0] || minQtd;

  return (
    <>
      <div className="pd">
        {/* Galeria: coluna de miniaturas + palco com zoom (carrossel unico) */}
        <div className="gal">
          <div className="thumbs">
            {slides.map((s, i) => {
              const thumbSrc = s.tipo === "video" ? s.posterSrc : s.src;
              const selo = SELO_SLIDE[s.tipo];
              return (
                <button
                  key={`${s.tipo}-${i}`}
                  type="button"
                  className={i === slideIdx ? "on" : ""}
                  onClick={() => {
                    if (s.tipo === "foto" && selecionarCorPelaFoto(s.src)) return;
                    setSlideIdx(i);
                  }}
                  aria-label={selo ? `${selo} (slide ${i + 1})` : `Imagem ${i + 1}`}
                >
                  {thumbSrc ? (
                    <img src={thumbSrc} alt="" />
                  ) : (
                    <span
                      style={{ display: "block", width: "100%", height: "100%", background: "var(--g-card)" }}
                    />
                  )}
                  {s.tipo === "video" && (
                    <span className="thplay" aria-hidden="true">
                      <Icon name="video" />
                    </span>
                  )}
                  {selo && <span className="thsel">{selo}</span>}
                </button>
              );
            })}
          </div>

          <div
            className={`stage${stageTipoClass}`}
            id="stage"
            ref={stageRef}
            onMouseMove={aoMover}
            onMouseLeave={aoSair}
          >
            <span className="halo" />
            {slideAtual?.tipo === "video" ? (
              <div className="stage-video">
                <iframe
                  src={`${slideAtual.embedUrl}?rel=0`}
                  title={`Vídeo do produto ${produto.nome}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : slideAtual && compostaAtiva && fotoComposta && corpoComposto ? (
              <PalcoComposto
                composta={fotoComposta}
                tampaSrc={slideAtual.src}
                corpoSrc={corpoCompostoSrc}
                ret={corpoComposto.ret}
                alt={`${produto.nome} (${rotuloBase}: ${corBaseNome})`}
                refZoom={refZoom}
                aoFalharCorpo={() =>
                  setCorposFalhos((a) =>
                    a.includes(corpoCompostoSrc) ? a : [...a, corpoCompostoSrc],
                  )
                }
              />
            ) : slideAtual ? (
              <img id="mimg" ref={refZoom} src={slideAtual.src} alt={produto.nome} />
            ) : null}
            <div className="fl">
              {novo && <span className="chip chip-orange">Novo</span>}
              {livreBpa && <span className="chip chip-sage">Livre de BPA</span>}
              <span className="chip chip-sage">Uso permanente</span>
              <span className="chip chip-sage">Reciclável</span>
            </div>

            {/* Setas + contador do carrossel (sobre o palco, aparecem no hover). */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  className="gar l"
                  onClick={() => passoSlide(-1)}
                  aria-label="Imagem anterior"
                >
                  <Icon name="chevron-left" />
                </button>
                <button
                  type="button"
                  className="gar r"
                  onClick={() => passoSlide(1)}
                  aria-label="Próxima imagem"
                >
                  <Icon name="chevron-right" />
                </button>
                <span className="gcnt">
                  {slideIdx + 1}/{slides.length}
                </span>
              </>
            )}
            {/* Legenda do slide (Ambiente/Medidas/Vídeo); vazia nas fotos. */}
            {seloAtual && <span className="gcap">{seloAtual}</span>}
          </div>

          {/* Nome da cor em destaque, logo abaixo da foto (E2). Produto simples e
              espelho: a base manda quando tem foto; quando SO o acessorio tem foto, a
              legenda mostra a cor de acessorio selecionada; sem foto de cor nenhuma, a
              base aparece com a nota de foto ilustrativa. */}
          {tampaIndependente ? (
            // LEGENDA DUPLA (tampa independente): as duas cores escolhidas, uma por
            // linha, com os rotulos do produto. Quando a foto nao mostra a cor de uma
            // das partes, a linha avisa: o cliente nao confunde a foto com o pedido.
            <div className="corcap duo" aria-live="polite">
              {baseSelecionavel && corBaseNome ? (
                <div className="ln">
                  <span className="dot" style={{ background: corHex }} />
                  <span className="k">{rotuloBase}</span>
                  <span className="vv">
                    <span className="v">{corBaseNome}</span>
                    {baseForaDaFoto && <span className="fora">não aparece na foto</span>}
                  </span>
                </div>
              ) : null}
              {corAcessorioNome ? (
                <div className="ln">
                  <span className="dot" style={{ background: corAcessorioHex }} />
                  <span className="k">{rotuloAcessorio}</span>
                  <span className="vv">
                    <span className="v">{corAcessorioNome}</span>
                    {acessorioForaDaFoto && <span className="fora">não aparece na foto</span>}
                  </span>
                </div>
              ) : null}
              {((baseSelecionavel && !!corBaseNome && baseForaDaFoto) ||
                (!!corAcessorioNome && acessorioForaDaFoto)) && (
                <div className="nota">
                  Foto ilustrativa. O pedido segue com as cores escolhidas.
                </div>
              )}
            </div>
          ) : baseCoresComFoto.length > 0 ? (
            legendaBase
          ) : temAcessorio && acessorioCoresComFoto.length > 0 ? (
            <div className="corcap" aria-live="polite">
              <span className="dot" style={{ background: corAcessorioHex }} />
              <span className="k">{rotuloAcessorio}</span>
              <span className="v">{corAcessorioNome}</span>
            </div>
          ) : baseSemFoto ? (
            // NENHUMA cor do produto tem foto: a legenda mostra a cor escolhida (a
            // escolha "valeu") e a nota. O selo nunca entra aqui (nao ha foto de cor).
            legendaBase
          ) : null}

          {/* Botoes de midia: navegam ate o slide certo no MESMO carrossel (sem modal). */}
          {temDimensoes && (
            <button
              type="button"
              className="vbtn"
              onClick={() => irParaSlide((s) => s.tipo === "dimensoes")}
            >
              <Icon name="ruler-measure" />
              Ver dimensões do produto
            </button>
          )}
          {embedUrl && (
            <button
              type="button"
              className="vbtn"
              onClick={() => irParaSlide((s) => s.tipo === "video")}
            >
              <Icon name="video" />
              Ver vídeo do produto
            </button>
          )}
        </div>

        {/* Informacoes + configurador */}
        <div className="pinfo">
          {/* Cabecalho: categoria -> codigo do site -> nome (grid vertical .ptop). */}
          <div className="ptop">
            <Link className="cat" href={`/catalogo?categoria=${produto.categoria}`}>
              {nomeCategoria(produto.categoria)}
            </Link>
            {produto.codigoSite && <span className="pcod">Cód. {produto.codigoSite}</span>}
            <h1>{nb(produto.nome)}</h1>
          </div>
          <p className="sub">
            {produto.detalhe?.linhaCurta ||
              produto.descricao ||
              `${produto.nome} personalizado com a sua logomarca, fabricado no Brasil. Pedidos a partir de ${fmt(minQtd)} unidades.`}
          </p>

          <div className="blk">
            {/* Seletor de cor BASE (garrafa): TODAS as cores do cadastro. Cor com
                foto troca a imagem ao clicar; cor sem foto so muda a escolha (a
                legenda abaixo da foto avisa). Toda cor com hex conhecido vira a
                bolinha padrao e so a cor sem hex nenhum cai no chip com nome.
                baseNaoPreencher (cor unica) continua sem seletor. */}
            {baseSelecionavel && baseCoresSelecao.length > 0 && (
              <div ref={baseSelRef} onPointerEnter={preCarregarCorpos} onFocus={preCarregarCorpos}>
                <div className="lbl">
                  <span className="cn">
                    {rotuloBase}
                    {corBaseNome ? (
                      <>
                        : <b>{corBaseNome}</b>
                      </>
                    ) : null}
                  </span>
                  {baseCoresSelecao.length > 1 && <span>{baseCoresSelecao.length} cores</span>}
                </div>
                <OpcoesDeCor
                  cores={baseCoresSelecao}
                  selecionada={corBaseNome}
                  aoEscolher={escolherCorBase}
                />
              </div>
            )}

            {/* Seletor de cor ACESSORIO (tampa) no caminho ESPELHO (tampa segue a
                garrafa). So renderiza quando a tampa NAO e independente. As opcoes
                sao sempre o espelho (cor da garrafa selecionada) + as excecoes
                liberadas por combinacao cadastrada com foto. Sem excecoes, aparece so
                o espelho (uma unica opcao, travada na cor da garrafa). */}
            {temAcessorio && !tampaIndependente && opcoesTampa.length > 0 && (
              <div>
                <div className="lbl">
                  <span className="cn">
                    {rotuloAcessorio}
                    {corAcessorioNome ? (
                      <>
                        : <b>{corAcessorioNome}</b>
                      </>
                    ) : null}
                  </span>
                  {opcoesTampa.length > 1 && <span>{opcoesTampa.length} cores</span>}
                </div>
                <div
                  className={`colors${opcoesTampa.length > 9 ? " sm" : ""}`}
                  style={{ "--cols": gridCols(opcoesTampa.length) } as CSSProperties}
                >
                  {opcoesTampa.map((o, i) => (
                    <button
                      key={`${o.nome}-${i}`}
                      type="button"
                      className={o.nome === corAcessorioNome ? "on" : ""}
                      style={{ background: o.hex }}
                      onClick={() => escolherCorAcessorio(o.nome)}
                      aria-label={
                        o.espelho ? `${o.nome} (igual à ${rotuloBase.toLowerCase()})` : o.nome
                      }
                      aria-pressed={o.nome === corAcessorioNome}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Seletor de cor ACESSORIO (tampa) INDEPENDENTE: paletas de corpo e tampa
                disjuntas (ex.: Squeeze 113GC = garrafa padrao + tampa Green Fibras). A
                tampa tem as PROPRIAS cores (nao espelha a garrafa), todas as do
                cadastro: com foto, a bolinha troca a imagem; sem foto, so muda a
                escolha (a legenda dupla avisa). Escolher aqui nao mexe na garrafa. */}
            {temAcessorio && tampaIndependente && acessorioCoresSelecao.length > 0 && (
              <div>
                <div className="lbl">
                  <span className="cn">
                    {rotuloAcessorio}
                    {corAcessorioNome ? (
                      <>
                        : <b>{corAcessorioNome}</b>
                      </>
                    ) : null}
                  </span>
                  {acessorioCoresSelecao.length > 1 && (
                    <span>{acessorioCoresSelecao.length} cores</span>
                  )}
                </div>
                <OpcoesDeCor
                  cores={acessorioCoresSelecao}
                  selecionada={corAcessorioNome}
                  aoEscolher={escolherCorAcessorio}
                />
              </div>
            )}

            {/* Quantidade: 3 campos (1 obrigatorio + 2 opcionais), cada >= minimo.
                Quando o produto tem impressao configuravel, cada campo vira um PAR
                com o seu dropdown de cores de impressao logo abaixo, os dois dentro
                de uma moldura cinza bem clara (.qty-col na grade .qtys.qtys-par) para
                deixar claro que quantidade + numero de cores daquela quantidade andam
                juntos. O dropdown da faixa so aparece quando ela tem quantidade
                (revelacao progressiva); ate la a coluna mostra so o campo. Sem
                impressao configuravel os campos seguem soltos (sem moldura e sem
                dropdown), exatamente como antes. */}
            <div>
              <div className="lbl">
                Quantidade <span>mínimo {fmt(minQtd)} unidades</span>
              </div>
              <div className={`qtys${temImpressao ? " qtys-par" : ""}`}>
                {[0, 1, 2].map((slot) => {
                  const bloqueada = faixaBloqueada(slot);
                  return (
                    <div className="qty-col" key={slot}>
                      <input
                        ref={(el) => {
                          qinRefs.current[slot] = el;
                        }}
                        className={
                          [erroQtd[slot] ? "err" : "", bloqueada ? "lock" : ""]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                        inputMode="numeric"
                        value={qtdsStr[slot]}
                        placeholder={slot === 0 ? fmt(minQtd) : "Opcional"}
                        onChange={(e) => setSlotDigitos(slot, e.target.value)}
                        onFocus={() => aoFocarSlot(slot)}
                        onBlur={() => aoSairSlot(slot)}
                        aria-disabled={bloqueada || undefined}
                        aria-label={
                          slot === 0
                            ? "Quantidade (obrigatória)"
                            : `Quantidade opcional ${slot + 1}`
                        }
                      />
                      {temImpressao && qtdsNum[slot] > 0 && (
                        <>
                          <span className="qty-col-cap" aria-hidden="true">
                            Cores de impressão
                          </span>
                          <SeletorCoresImpressao
                            max={coresMax}
                            valor={coresImpr[slot]}
                            onEscolher={(n) => escolherCoresImpr(slot, n)}
                            qtd={qtdsNum[slot]}
                            erro={erroCor[slot]}
                            compacto
                            semRotulo
                            idGrupo={`impr-pdp-${slot}`}
                            temCromia={temCromia}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className={`warn${abaixoDoMinimo ? " on" : ""}`} id="qw">
                O pedido mínimo é de {fmt(minQtd)} unidades. Para volumes menores, fale com o
                especialista.
              </div>
            </div>

            <div className="buy" id="buyrow" ref={buyRef}>
              <button type="button" className="btn btn-cta btn-lg" onClick={aoAdicionar}>
                <Icon name="shopping-bag" />
                Adicionar ao orçamento
              </button>
              <a
                className="btn btn-ghost btn-lg"
                href={waText}
                target="_blank"
                rel="noopener"
                aria-label="WhatsApp"
              >
                <Icon name="brand-whatsapp" />
              </a>
            </div>

            <div className="assure">
              <div>
                <Icon name="circle-check" />
                <span>
                  <b>Sem pagamento online.</b> Você monta o orçamento e um especialista retorna com a
                  proposta.
                </span>
              </div>
              <div>
                <Icon name="building-factory-2" />
                <span>
                  Fabricado pela BB Brindes, empresa do Grupo BB. Prazo de produção informado na
                  proposta.
                </span>
              </div>
              <div>
                <Icon name="truck-delivery" />
                <span>Entrega para todo o Brasil.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de compra fixa no rodape (#sbuy) */}
      <div className={`sticky-buy${sbOn ? " on" : ""}`} id="sbuy">
        <div className="wrap">
          {mainSrc ? <img src={mainSrc} alt="" /> : null}
          <div className="info">
            <b>{produto.nome}</b>
            <small id="sbinfo">
              {fmt(qtdSticky)} unidades{corSticky ? ` · ${corSticky}` : ""}
            </small>
          </div>
          <div className="r">
            <a className="btn btn-ghost" href={WA} target="_blank" rel="noopener">
              <Icon name="brand-whatsapp" />
              Especialista
            </a>
            <button type="button" className="btn btn-cta" onClick={aoAdicionar}>
              <Icon name="shopping-bag" />
              Adicionar ao orçamento
            </button>
          </div>
        </div>
      </div>

      {/* Toast de confirmacao (espelha o toast() do mockup) */}
      <div className={`toast${toastMsg ? " on" : ""}`} role="status" aria-live="polite">
        <Icon name="circle-check" />
        <span>{toastMsg}</span>
      </div>
    </>
  );
}
