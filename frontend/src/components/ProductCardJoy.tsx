"use client";

import Link from "next/link";
import type { Produto } from "@/lib/types";
import { imgSrc } from "@/lib/asset";
import { useNomeCategoria } from "@/lib/categorias-context";
import { nb } from "@/data/home-joy";
import { useCart } from "@/lib/cart";
import { useCartUI } from "@/lib/cart-ui";
import { itemQuickAdd, rotuloIrParaPdp } from "@/lib/quickAdd";
import Icon from "@/components/Icon";

// Minimo de pedido PADRAO: usado so como fallback quando o produto nao traz
// quantidadeMinima (edge de cadastro). O minimo real vem por produto, do backend
// (produto.quantidadeMinima = 50 ou 100).
const MIN_PADRAO = 100;

// Quick-add (.qa do mockup): botao "Adicionar ao orcamento" que aparece no hover
// do card. Fica num componente proprio para que so o catalogo (quickActions)
// assine o carrinho; na home o card nao chama useCart. So adiciona direto quando
// NAO ha cor a escolher (no maximo uma cor escolhivel e sem acessorio); ai abre a
// gaveta de orcamento (como o addToCart() do mockup).
// Havendo escolha de cor (acessorio/tampa, ou mais de uma cor na PDP) o botao vira
// "Escolher cores" / "Escolher cor" e leva para a PDP (regra em lib/quickAdd).
function QuickAdd({ produto }: { produto: Produto }) {
  const { adicionar } = useCart();
  const { abrir } = useCartUI();

  const rotuloPdp = rotuloIrParaPdp(produto);
  if (rotuloPdp) {
    return (
      <div className="qa">
        <Link className="btn btn-cta btn-sm btn-block" href={`/produto/${produto.slug}`}>
          <Icon name="palette" />
          <span>{rotuloPdp}</span>
        </Link>
      </div>
    );
  }

  // Adiciona a unica cor escolhivel + 1a quantidade = minimo do produto (100 por padrao
  // quando o produto nao traz quantidadeMinima), e abre a gaveta de orcamento
  // (comportamento do addToCart() do mockup). O badge do header ja incrementa
  // pelo CartProvider. O item leva o minimo e a configuracao de impressao do
  // produto (coresImpressaoMax, temCromia) pra /orcamento validar por produto e
  // exigir a escolha de cores de impressao.
  const adicionarAoOrcamento = () => {
    adicionar(itemQuickAdd(produto));
    abrir();
  };

  return (
    <div className="qa">
      <button
        type="button"
        className="btn btn-cta btn-sm btn-block"
        onClick={adicionarAoOrcamento}
      >
        <Icon name="plus" />
        <span className="lf">Adicionar ao orçamento</span>
        <span className="ls">Adicionar</span>
      </button>
    </div>
  );
}

// Card de produto na identidade da Joy, espelhando a .card do mockup funcional:
// painel de imagem com fundo var(--g-card); o mockup lifestyle fica na frente e
// o produto real aparece no hover (.alt invertida, pedido da Joy 27/10),
// tags (Novo / Ecologico), nome, categoria (eyebrow .ln) e swatches de cor.
//
// Client-safe: usado tanto na home (server component, SEM quick-actions) quanto
// no catalogo (COM quick-actions). As quick-actions so montam quando
// `quickActions` e true: o quick-add (.qa) e o botao de quickview (.qv, que
// dispara onQuickview). Dado REAL do Payload (getProdutos), fallback no mock.
export default function ProductCardJoy({
  produto,
  quickActions = false,
  onQuickview,
}: {
  produto: Produto;
  quickActions?: boolean;
  onQuickview?: (produto: Produto) => void;
}) {
  const nomeCategoria = useNomeCategoria();
  // Foto real do produto (cutout limpo), camada de baixo do painel. Fallback no
  // mockup se o produto nao tiver foto (edge raro).
  const fotoReal = imgSrc(produto.imagens?.[0]) || imgSrc(produto.imagemAmbientada);
  // Mockup lifestyle (com a marca aplicada). Pedido da Joy (27/10): o mockup vai
  // na FRENTE do card e o produto real aparece no HOVER (inverteu o que estava).
  // A .ph img.alt (design-system.css) agora fica visivel em repouso e some no
  // hover, revelando a foto real embaixo. So entra quando ha mockup E foto real;
  // sem mockup, o card mostra so a foto real, sem inversao.
  const fotoMockup =
    produto.imagemAmbientada && produto.imagens?.[0]
      ? imgSrc(produto.imagemAmbientada)
      : "";
  // Produto que so tem imagemAmbientada (sem foto real na galeria): nao ha camada
  // .alt (fotoMockup fica vazio), entao a ambientada cai na camada BASE. Sem este
  // flag ela herdaria o 68%x72% contain (pequena, com moldura). Espelha EXATAMENTE
  // a truthiness de fotoMockup (campos crus, nao o imgSrc), so que invertida: quando
  // NAO ha foto real mas HA ambientada, marca a base com .fill para preencher (cover).
  const soAmbientada = !produto.imagens?.[0] && !!produto.imagemAmbientada;
  const categoria = produto.categoria ? nomeCategoria(produto.categoria) : "";
  const eco = (produto.tags ?? []).includes("ecologico");
  const novo = (produto.destaques ?? []).includes("lancamento");
  // Produto com video da linha: o card sinaliza com um selo de filmadora (item 8).
  const temVideo = !!produto.videoUrl;
  const cores = produto.cores ?? [];
  const href = `/produto/${produto.slug}`;
  // Minimo de pedido do produto, lido do backend (quantidadeMinima); fallback 100.
  const min = produto.quantidadeMinima ?? MIN_PADRAO;

  return (
    <article className="card">
      <div className="phw">
        <Link href={href} className="ph" aria-label={produto.nome}>
          {fotoReal ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fotoReal}
              alt={produto.nome}
              loading="lazy"
              className={soAmbientada ? "fill" : undefined}
            />
          ) : (
            // Produto sem foto real (gap de cadastro): no lugar do painel vazio,
            // um placeholder neutro e discreto. Icone de caixa (coerente com
            // brinde/produto) centralizado no gradiente do .ph, em tom suave
            // (var(--muted)). Decorativo: o aria-label do Link ja carrega o nome
            // do produto, entao o Icon fica aria-hidden (padrao do componente).
            <span
              className="ph-ph"
              style={{
                display: "inline-flex",
                color: "var(--muted)",
                fontSize: "46px",
                opacity: 0.45,
              }}
            >
              <Icon name="package" />
            </span>
          )}
          {fotoMockup ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="alt" src={fotoMockup} alt="" loading="lazy" />
          ) : null}
        </Link>

        {(novo || eco) && (
          <div className="tags">
            {novo && <span className="chip chip-orange">Novo</span>}
            {eco && <span className="chip chip-sage">Ecológico</span>}
          </div>
        )}

        {quickActions && onQuickview && (
          <button
            type="button"
            className="qv"
            aria-label="Ver rápido"
            onClick={() => onQuickview(produto)}
          >
            <Icon name="eye" />
          </button>
        )}

        {quickActions && <QuickAdd produto={produto} />}
      </div>

      <div className="bd">
        {categoria && <span className="ln">{categoria}</span>}
        <h3>
          <Link href={href}>{nb(produto.nome)}</Link>
        </h3>
        <div className="meta">
          <div className="sw">
            {cores.slice(0, 5).map((c) => (
              <i key={c.nome} style={{ background: c.hex }} />
            ))}
            {cores.length > 5 && (
              <small style={{ fontSize: "11px", color: "var(--muted)" }}>
                +{cores.length - 5}
              </small>
            )}
          </div>
          <span className="mnv">
            {temVideo && (
              <Link href={href} className="cam" aria-label="Ver vídeo do produto" title="Ver vídeo">
                <Icon name="video" />
              </Link>
            )}
            <span className="min">mín. {min} un.</span>
          </span>
        </div>
      </div>
    </article>
  );
}
