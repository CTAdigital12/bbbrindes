"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart";
import { useCartUI } from "@/lib/cart-ui";
import Icon from "@/components/Icon";
import type { Campanha } from "@/data/campanhas";
import { imagemCampanha } from "@/lib/campanhas-vitrine";
import { imgSrc } from "@/lib/asset";
import type { SiteConfig } from "@/lib/types";
import { formatarMinimo } from "@/lib/minimo";

// Links de categoria da barra de navegacao (subconjunto curado, igual ao mockup
// da Joy). Apontam pras rotas reais do App Router (/catalogo?categoria=slug).
const CATS: { label: string; href: string; hot?: boolean; eco?: boolean }[] = [
  { label: "Todos os produtos", href: "/catalogo" },
  { label: "Ecologicos", href: "/catalogo?categoria=green-plasticaria&categoria=green-fibras&categoria=medalhas-trofeus", eco: true },
  { label: "Copos", href: "/catalogo?categoria=copos" },
  { label: "Canecas e xicaras", href: "/catalogo?categoria=canecas-xicaras" },
  { label: "Squeezes", href: "/catalogo?categoria=squeezes" },
  { label: "To go", href: "/catalogo?categoria=to-go-viagem" },
  { label: "Infantil", href: "/catalogo?categoria=infantil" },
  { label: "Lançamentos", href: "/catalogo" },
];

const INST: { label: string; href: string }[] = [
  { label: "Quem somos", href: "/quem-somos" },
  { label: "Cases", href: "/cases" },
  { label: "Blog", href: "/blog" },
  { label: "Catalogos", href: "/catalogos" },
  { label: "Contato", href: "/contato" },
  { label: "SAC", href: "/sac" },
];

// Faixa do topo. O numero do pedido minimo NAO fica escrito aqui: vem do cadastro
// (menor quantidadeMinima entre os produtos do site, lido no build pelo layout).
// Sem valor valido (API fora do ar, cadastro sem minimo) a frase sai sem numero.
function promessas(menorMinimo: number | null | undefined): { icon: string; texto: string }[] {
  const minimo = formatarMinimo(menorMinimo);
  return [
    { icon: "building-factory-2", texto: "Fabrica propria ha 27 anos" },
    {
      icon: "package",
      texto: minimo ? `Pedidos a partir de ${minimo} unidades` : "Pedido minimo conforme o produto",
    },
    { icon: "truck-delivery", texto: "Entrega para todo o Brasil" },
    { icon: "certificate", texto: "Atoxidade certificada" },
  ];
}

export default function Header({
  config,
  campanhas,
  menorMinimo = null,
}: {
  config: SiteConfig;
  campanhas: Campanha[];
  // Menor pedido minimo do site (ver lib/minimo.ts). null = frase sem numero.
  menorMinimo?: number | null;
}) {
  const { totalProdutos } = useCart();
  const { abrir } = useCartUI();
  const router = useRouter();
  const pathname = usePathname();
  const [busca, setBusca] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [campOpen, setCampOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Fecha overlays ao trocar de rota.
  useEffect(() => {
    setMenuOpen(false);
    setCampOpen(false);
  }, [pathname]);

  // Esconde o WhatsApp flutuante e trava o scroll quando o menu mobile abre.
  useEffect(() => {
    document.body.classList.toggle("drawer-on", menuOpen);
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.classList.remove("drawer-on");
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  function submeterBusca(e: React.FormEvent) {
    e.preventDefault();
    const q = busca.trim();
    router.push(q ? `/catalogo?q=${encodeURIComponent(q)}` : "/catalogo");
    setMenuOpen(false);
  }

  return (
    <>
      <div className="topbar">
        <div className="wrap">
          <div className="rot" aria-hidden="true">
            {promessas(menorMinimo).map((p) => (
              <span key={p.texto}>
                <Icon name={p.icon} />
                {p.texto}
              </span>
            ))}
          </div>
          <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
            <a href={`https://wa.me/${config.whatsapp}`} target="_blank" rel="noopener">
              <Icon name="brand-whatsapp" />
              {config.telefone}
            </a>
          </div>
        </div>
      </div>

      <header className={`site${scrolled ? " scrolled" : ""}`}>
        <div className="wrap hrow">
          <button
            className="menu-m xbtn"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
          >
            <Icon name="menu-2" />
          </button>

          <Link href="/" className="logo" aria-label="BB Brindes, pagina inicial" />

          <form className="search" role="search" onSubmit={submeterBusca}>
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Busque por produto, categoria ou ocasiao"
              aria-label="Buscar"
            />
            <button type="submit" aria-label="Buscar">
              <Icon name="search" />
            </button>
          </form>

          <div className="hact">
            <Link href="/catalogos" className="btn btn-ghost btn-sm catd">
              <Icon name="book-2" />
              Catálogo digital
            </Link>
            <Link href="/revendedor/login" className="btn btn-ghost btn-sm rev">
              Revendedor
            </Link>
            <button
              type="button"
              className="btn btn-deep btn-sm cartbtn"
              onClick={abrir}
              aria-label="Abrir orçamento"
            >
              <Icon name="shopping-bag" />
              <span className="lbl-c">Orçamento</span>
              <span className="badge">{totalProdutos}</span>
            </button>
          </div>
        </div>

        <nav className="cats">
          <div className="wrap">
            {CATS.map((c) => {
              const cls = [c.eco ? "eco" : "", pathname === c.href ? "on" : ""]
                .filter(Boolean)
                .join(" ");
              return (
                <Link key={c.label} href={c.href} className={cls || undefined}>
                  {c.eco && <Icon name="leaf" />}
                  {c.label}
                </Link>
              );
            })}
            {campanhas.length > 0 ? <button
              type="button"
              className={`ddb${campOpen ? " on" : ""}`}
              onClick={() => setCampOpen((o) => !o)}
              aria-expanded={campOpen}
            >
              <Icon name="alarm" />
              Campanhas
              <Icon name="chevron-down" />
            </button> : null}
            {campanhas.some((c) => c.slug === "natal") ? <Link href="/campanha/natal" className="hot">
              {campanhas.find((c) => c.slug === "natal")?.nome}
            </Link> : null}
            <span className="inst">
              {INST.filter((i) => ["/quem-somos"].includes(i.href)).map((i) => (
                <Link key={i.href} href={i.href} className={pathname === i.href ? "on" : undefined}>
                  {i.label}
                </Link>
              ))}
            </span>
          </div>

        </nav>

        <div className={`ddp${campOpen ? " on" : ""}`}>
          <div className="wrap">
            <div className="ddh">
              <b>Campanhas e datas</b>
              <span>Uma pagina para cada data, com os brindes mais pedidos.</span>
            </div>
            <div className="ddg">
              {campanhas.map((c) => {
                const imagem = imagemCampanha(c);
                return (
                  <Link key={c.slug} href={`/campanha/${c.slug}`} className="tile"
                    style={!imagem ? { backgroundColor: "#004431" } : undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {imagem ? <img src={imgSrc(imagem)} alt="" /> : null}
                    <span className="lb">{c.nome}</span>
                    <span className="mes">{c.mes}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Menu mobile (drawer da esquerda). Chrome pelo design-system.css, miolo em Tailwind. */}
      <div
        className={`scrim${menuOpen ? " on" : ""}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`drawer left${menuOpen ? " on" : ""}`}
        aria-label="Menu"
        aria-hidden={!menuOpen}
      >
        <div className="dh">
          <span className="logo" style={{ width: 120, height: 30 }} aria-label="BB Brindes" />
          <button className="xbtn" onClick={() => setMenuOpen(false)} aria-label="Fechar menu">
            <Icon name="x" />
          </button>
        </div>
        <div className="db">
          <form className="search" role="search" onSubmit={submeterBusca} style={{ maxWidth: "none" }}>
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar..."
              aria-label="Buscar"
            />
            <button type="submit" aria-label="Buscar">
              <Icon name="search" />
            </button>
          </form>

          <nav className="mt-5 flex flex-col">
            <span className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-brand-muted">
              Categorias
            </span>
            {CATS.map((c) => (
              <Link
                key={c.label}
                href={c.href}
                className="rounded-pill px-3 py-2 text-[15px] font-medium text-brand-ink hover:bg-brand-cream"
              >
                {c.label}
              </Link>
            ))}
          </nav>

          {campanhas.length > 0 ? <nav className="mt-5 flex flex-col border-t border-brand-line pt-4" aria-label="Campanhas">
            <span className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-brand-muted">Campanhas</span>
            {campanhas.map((c) => <Link key={c.slug} href={`/campanha/${c.slug}`}
              className="rounded-pill px-3 py-2 text-[15px] font-medium text-brand-ink hover:bg-brand-cream">{c.nome}</Link>)}
          </nav> : null}

          <nav className="mt-5 flex flex-col border-t border-brand-line pt-4">
            <span className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-brand-muted">
              Institucional
            </span>
            {INST.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="rounded-pill px-3 py-2 text-[15px] font-medium text-brand-ink hover:bg-brand-cream"
              >
                {i.label}
              </Link>
            ))}
            <Link
              href="/revendedor/login"
              className="rounded-pill px-3 py-2 text-[15px] font-medium text-brand-ink hover:bg-brand-cream"
            >
              Area do revendedor
            </Link>
          </nav>
        </div>
      </aside>
    </>
  );
}
