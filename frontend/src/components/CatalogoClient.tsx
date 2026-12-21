"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { categoriasDoProduto, type Produto } from "@/lib/types";
import { useCategorias, useNomeCategoria } from "@/lib/categorias-context";
import type { Campanha } from "@/data/campanhas";
import { produtosDaCampanha } from "@/lib/campanhas-vitrine";
import { produtos as produtosMock } from "@/data/produtos";
import { useCart } from "@/lib/cart";
import { useCartUI } from "@/lib/cart-ui";
import { itemQuickAdd, rotuloIrParaPdp } from "@/lib/quickAdd";
import { codigoCasaBusca, normalizarTexto, produtoCasaBusca } from "@/lib/busca";
import { imgSrc } from "@/lib/asset";
import { formatarMinimo, menorMinimoDoSite } from "@/lib/minimo";
import { WA, nb } from "@/data/home-joy";
import Icon from "@/components/Icon";
import ProductCardJoy from "@/components/ProductCardJoy";

// Catalogo da Joy (espelha a funcao catalogo() do mockup funcional). Classes
// verbatim do design-system.css: .crumb, .ptitle, .cat-l, .filt, .cbar, .pgrid, .empty,
// .modal#qv. Produtos REAIS vindos de getProdutos (passados pelo page.tsx);
// filtro e ordenacao 100% client-side. Sem faixa de preco (o site nao mostra
// preco). A leitura inicial dos filtros vem da querystring (?categoria=, ?q=,
// ?material=, ?cor=); mudancas na pagina ficam em estado local.

type Grupo = "categoria" | "material";
type Facetas = Record<Grupo, string[]>;
type Ord = "rel" | "novo" | "az";

// Taxonomia fixa dos filtros, igual ao mockup. (Filtro de cor removido a pedido
// do Plinio: "a pessoa nao filtra por cor". Filtro de aplicacao removido: o
// backend nao traz aplicacoes, entao aparecia tudo zerado.)
const MATERIAIS = ["Fibra natural", "Plastico", "Plastico reciclado"];

// A familia "Ecologicos" agrupa 3 categorias (ver data/categorias.ts). O link
// "Ecologicos" do menu filtra pela UNIAO das 3 (3 params ?categoria=). Quando o
// filtro ativo e exatamente essa familia, o titulo mostra "Ecologicos" no lugar
// do generico "Catalogo", pra deixar claro que a vitrine esta na linha ecologica.
const FAMILIA_ECO = ["green-plasticaria", "green-fibras", "medalhas-trofeus"];

const toOrd = (v: string | null): Ord => (v === "novo" || v === "az" ? v : "rel");
const ehNovo = (p: Produto) => (p.destaques ?? []).includes("lancamento");

// Classifica o material (texto livre da planilha) nos 3 baldes do filtro que o
// Plinio pediu: "recicl" (PLASTICO RECICLAVEL = linha Green Plasticaria), senao
// "fibra" (Green Fibras), senao plastico comum (PP, PS, PSAI, PEAD...). Produto
// sem material fica fora dos tres.
const bucketMaterial = (material: string): string => {
  const m = normalizarTexto(material);
  if (!m) return "";
  if (m.includes("recicl")) return "Plastico reciclado";
  if (m.includes("fibra")) return "Fibra natural";
  return "Plastico";
};

export default function CatalogoClient({
  produtos = produtosMock,
  campanhas = [],
}: {
  produtos?: Produto[];
  campanhas?: Campanha[];
}) {
  const sp = useSearchParams();
  const spKey = sp.toString();

  // Categorias e nome por slug vindos do admin (CategoriasProvider no layout), no
  // lugar da lista fixa. nomeCategoria e estavel (useCallback), seguro nas deps.
  const categorias = useCategorias();
  const nomeCategoria = useNomeCategoria();

  // Filtros de facetas (checkbox) ficam em estado; inicializam da querystring.
  const [facetas, setFacetas] = useState<Facetas>(() => ({
    categoria: sp.getAll("categoria"),
    material: sp.getAll("material"),
  }));
  const [ord, setOrd] = useState<Ord>(() => toOrd(sp.get("ord")));
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [qvProduto, setQvProduto] = useState<Produto | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  // q e novo vem direto da URL (nao sao chips nem checkbox): so filtram e
  // definem o titulo. Busca mora no header; "Lancamentos" vem de ?novo=1.
  const q = sp.get("q") ?? "";
  const novo = sp.get("novo");
  // Filtro por campanha: URL-only (?campanha=slug), acionado pelo link da landing
  // da campanha ("Ver todos os produtos"). Nao vira checkbox/faceta na sidebar.
  const campanhaSlug = sp.get("campanha");
  const campanhaProdutos = useMemo(
    () => produtosDaCampanha(campanhas, campanhaSlug),
    [campanhas, campanhaSlug],
  );

  const { adicionar } = useCart();
  const { abrir } = useCartUI();

  // Frase do pedido minimo abaixo do titulo. O numero vem do cadastro: menor
  // quantidadeMinima da lista COMPLETA do catalogo (nao da lista filtrada). Sem
  // valor valido (ex.: dados de exemplo, que nao trazem minimo) sai sem numero.
  const fraseMinimo = useMemo(() => {
    const minimo = formatarMinimo(menorMinimoDoSite(produtos));
    return minimo ? `Pedidos a partir de ${minimo} unidades.` : "Pedido mínimo conforme o produto.";
  }, [produtos]);

  // Recarrega os filtros quando a querystring muda (busca do header, link de
  // categoria, "Limpar"). Alteracoes feitas na propria pagina nao mexem na URL.
  useEffect(() => {
    setFacetas({
      categoria: sp.getAll("categoria"),
      material: sp.getAll("material"),
    });
    setOrd(toOrd(sp.get("ord")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spKey]);

  // Botao "Filtros" (.mfil) e o drawer da esquerda so no mobile (<=760), como o
  // JS do mockup. Fora disso a sidebar fica fixa (sticky).
  useEffect(() => {
    const mq = window.matchMedia("(max-width:760px)");
    const atualizar = () => setIsMobile(mq.matches);
    atualizar();
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);

  // Scrim/overlay aberto (drawer de filtro no mobile OU quickview): esconde o
  // WhatsApp flutuante (body.drawer-on) e trava o scroll, como o open() do mockup.
  const overlayAberto = (filtrosAbertos && isMobile) || qvProduto !== null;
  useEffect(() => {
    document.body.classList.toggle("drawer-on", overlayAberto);
    document.body.style.overflow = overlayAberto ? "hidden" : "";
    return () => {
      document.body.classList.remove("drawer-on");
      document.body.style.overflow = "";
    };
  }, [overlayAberto]);

  // Fecha filtro/quickview no Esc.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFiltrosAbertos(false);
        setQvProduto(null);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  function alternar(grupo: Grupo, valor: string) {
    setFacetas((f) => {
      const tem = f[grupo].includes(valor);
      return { ...f, [grupo]: tem ? f[grupo].filter((v) => v !== valor) : [...f[grupo], valor] };
    });
  }

  function fecharOverlays() {
    setFiltrosAbertos(false);
    setQvProduto(null);
  }

  // Adicionar rapido do quickview: mesmo item do botao do card (lib/quickAdd), ja
  // com a configuracao de impressao do produto pra /orcamento exigir a escolha.
  // Produto com cor a escolher (acessorio/tampa ou mais de uma cor) nao passa por
  // aqui: o botao vira link pra PDP.
  function adicionarQuickview(p: Produto) {
    adicionar(itemQuickAdd(p));
    // Fecha o quickview e abre a gaveta de orcamento (como o addToCart do mockup).
    setQvProduto(null);
    abrir();
  }

  // Contagens por opcao (.n): total de produtos por valor, sobre a lista inteira
  // (independente dos filtros ativos), igual ao grp() do mockup.
  const contar = (pred: (p: Produto) => boolean) => produtos.filter(pred).length;

  const resultados = useMemo(() => {
    const lista = produtos.filter((p) => {
      if (campanhaSlug && !campanhaProdutos.has(p.slug)) return false;
      if (
        facetas.categoria.length &&
        !categoriasDoProduto(p).some((c) => facetas.categoria.includes(c))
      )
        return false;
      if (facetas.material.length && !facetas.material.includes(bucketMaterial(p.material)))
        return false;
      // Busca por texto (nome, categoria, descricao, material) OU pelo codigo do
      // produto no site ("113GC", "113 gc", "233pb"). Regra em lib/busca.
      if (!produtoCasaBusca(p, q, nomeCategoria)) return false;
      if (novo && !ehNovo(p)) return false;
      return true;
    });
    if (ord === "az") return [...lista].sort((a, b) => a.nome.localeCompare(b.nome));
    if (ord === "novo") return [...lista].sort((a, b) => Number(ehNovo(b)) - Number(ehNovo(a)));
    // Ordem padrao: quem casou pelo CODIGO vem primeiro (quem digita "300" quer o
    // produto 300 antes dos que so citam "300 mL" no nome). Ordenacao estavel: o
    // resto segue na ordem de sempre, e busca por palavra nao muda de ordem.
    if (q) {
      return [...lista].sort(
        (a, b) =>
          Number(codigoCasaBusca(b.codigoSite, q)) - Number(codigoCasaBusca(a.codigoSite, q)),
      );
    }
    return lista;
  }, [produtos, facetas, q, novo, ord, nomeCategoria, campanhaSlug, campanhaProdutos]);

  // Titulo dinamico da .ptitle (mesma regra do mockup). Com ?campanha=, usa o nome
  // da campanha (fallback pro proprio slug quando ela nao esta publicada).
  const campanhaNome = campanhaSlug
    ? (campanhas.find((c) => c.slug === campanhaSlug)?.nome ?? campanhaSlug)
    : "";
  // Filtro ativo e exatamente a familia Ecologicos (as 3 categorias green)?
  const ehFamiliaEco =
    facetas.categoria.length === FAMILIA_ECO.length &&
    FAMILIA_ECO.every((s) => facetas.categoria.includes(s));
  const titulo = campanhaSlug
    ? campanhaNome
    : ehFamiliaEco
      ? "Ecológicos"
      : facetas.categoria.length === 1
        ? nomeCategoria(facetas.categoria[0])
        : q
          ? `Resultados para “${q}”`
          : novo
            ? "Lançamentos"
            : "Catálogo";

  // Chips de filtro ativo (removiveis): categoria/material.
  const chips: { grupo: Grupo; valor: string; rotulo: string }[] = [
    ...facetas.categoria.map((v) => ({ grupo: "categoria" as const, valor: v, rotulo: nomeCategoria(v) })),
    ...facetas.material.map((v) => ({ grupo: "material" as const, valor: v, rotulo: v })),
  ];

  // Renderiza um grupo de filtro (grp() do mockup): titulo + checkboxes com .n.
  const grupo = (
    tituloGrupo: string,
    chave: Grupo,
    opcoes: { valor: string; rotulo: string; contagem: number; cor?: string }[],
  ) => (
    <>
      <h4>{tituloGrupo}</h4>
      {opcoes.map((o) => (
        <label key={o.valor}>
          <input
            type="checkbox"
            checked={facetas[chave].includes(o.valor)}
            onChange={() => alternar(chave, o.valor)}
          />
          {o.cor && (
            <i
              style={{
                width: 14,
                height: 14,
                borderRadius: "50%",
                background: o.cor,
                boxShadow: "inset 0 0 0 1px rgba(0,0,0,.15)",
              }}
            />
          )}
          {o.rotulo}
          <span className="n">{o.contagem}</span>
        </label>
      ))}
    </>
  );

  return (
    <div className="wrap">
      <div className="crumb">
        <Link href="/">Início</Link>/<span>{titulo}</span>
      </div>

      <div className="ptitle">
        <h1>{titulo}</h1>
        <p>
          {`Brindes corporativos personalizados com a sua marca, fabricados no Brasil. ${fraseMinimo}`}
        </p>
      </div>

      <div className="cat-l">
        <aside className={`filt${filtrosAbertos ? " on" : ""}`} id="filt">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 6,
            }}
          >
            <b>Filtros</b>
            <Link className="link" href="/catalogo" style={{ fontSize: 13 }}>
              Limpar
            </Link>
          </div>

          {grupo(
            "Categoria",
            "categoria",
            categorias.map((c) => ({
              valor: c.slug,
              rotulo: c.nome,
              contagem: contar((p) => categoriasDoProduto(p).includes(c.slug)),
            })),
          )}
          {grupo(
            "Material",
            "material",
            MATERIAIS.map((m) => ({
              valor: m,
              rotulo: m,
              contagem: contar((p) => bucketMaterial(p.material) === m),
            })),
          )}
        </aside>

        <div>
          <div className="cbar">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {isMobile && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm mfil"
                  onClick={() => setFiltrosAbertos(true)}
                >
                  <Icon name="adjustments-horizontal" />
                  Filtros
                </button>
              )}
              <b>
                {resultados.length} produto{resultados.length === 1 ? "" : "s"}
              </b>
              <div className="act">
                {chips.map((c) => (
                  <button
                    key={`${c.grupo}-${c.valor}`}
                    type="button"
                    onClick={() => alternar(c.grupo, c.valor)}
                  >
                    {c.rotulo} <Icon name="x" />
                  </button>
                ))}
              </div>
            </div>
            <select
              className="sel"
              id="ord"
              aria-label="Ordenar"
              value={ord}
              onChange={(e) => setOrd(toOrd(e.target.value))}
            >
              <option value="rel">Mais pedidos</option>
              <option value="novo">Lançamentos</option>
              <option value="az">A–Z</option>
            </select>
          </div>

          {resultados.length ? (
            <div className="pgrid">
              {resultados.map((p) => (
                <ProductCardJoy
                  key={p.slug}
                  produto={p}
                  quickActions
                  onQuickview={(prod) => setQvProduto(prod)}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              <h3 style={{ margin: "0 0 6px" }}>Nenhum produto com esses filtros</h3>
              <p style={{ color: "var(--muted)" }}>
                Fale com um especialista: fabricamos projetos especiais sob demanda.
              </p>
              <a className="btn btn-wa" href={WA} target="_blank" rel="noopener">
                <Icon name="brand-whatsapp" />
                Falar no WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Scrim compartilhado: drawer de filtro (mobile) + quickview. */}
      <div
        className={`scrim${overlayAberto ? " on" : ""}`}
        onClick={fecharOverlays}
        aria-hidden="true"
      />

      {/* Quickview (.modal#qv). Sempre no DOM (fica invisivel ate abrir). */}
      <div
        className={`modal${qvProduto ? " on" : ""}`}
        id="qv"
        role="dialog"
        aria-modal="true"
        aria-hidden={!qvProduto}
      >
        {qvProduto && (
          <>
            <div className="mph">
              {imgSrc(qvProduto.imagens?.[0]) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imgSrc(qvProduto.imagens?.[0])} alt={qvProduto.nome} />
              ) : null}
            </div>
            <div className="mbd">
              <button
                type="button"
                className="xbtn"
                onClick={() => setQvProduto(null)}
                aria-label="Fechar"
              >
                <Icon name="x" />
              </button>
              <span className="eyebrow">{nomeCategoria(qvProduto.categoria)}</span>
              <h2 style={{ margin: 0, fontSize: 26, lineHeight: 1.15, letterSpacing: "-.02em" }}>
                {nb(qvProduto.nome)}
              </h2>
              <p style={{ margin: 0, color: "var(--muted)" }}>
                {qvProduto.descricao ||
                  `Personalizado com a sua logomarca. Pedido mínimo de ${qvProduto.quantidadeMinima ?? 100} unidades.`}
              </p>
              <div className="sw">
                {(qvProduto.cores ?? []).slice(0, 5).map((c) => (
                  <i key={c.nome} style={{ background: c.hex }} />
                ))}
                {(qvProduto.cores ?? []).length > 5 && (
                  <small style={{ fontSize: "11px", color: "var(--muted)" }}>
                    +{(qvProduto.cores ?? []).length - 5}
                  </small>
                )}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(qvProduto.tags ?? []).includes("ecologico") && (
                  <span className="chip chip-sage">Ecológico</span>
                )}
                <span className="chip chip-sage">Uso permanente</span>
              </div>
              {rotuloIrParaPdp(qvProduto) ? (
                // Produto com cor a escolher (acessorio/tampa, ou mais de uma cor na
                // PDP): a escolha so e feita na PDP, entao o botao leva pra la em vez
                // de adicionar um item incompleto ou com cor que o cliente nao escolheu.
                <Link
                  className="btn btn-cta btn-lg"
                  style={{ marginTop: "auto" }}
                  href={`/produto/${qvProduto.slug}`}
                >
                  <Icon name="palette" />
                  {rotuloIrParaPdp(qvProduto)}
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn btn-cta btn-lg"
                  style={{ marginTop: "auto" }}
                  onClick={() => adicionarQuickview(qvProduto)}
                >
                  <Icon name="plus" />
                  Adicionar ao orçamento
                </button>
              )}
              <Link className="link" href={`/produto/${qvProduto.slug}`}>
                Ver detalhes do produto <Icon name="arrow-right" />
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
