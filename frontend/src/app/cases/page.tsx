import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import FinalCta from "@/components/FinalCta";
import { getCases } from "@/lib/content";
import { imgSrc } from "@/lib/asset";
import { QUOTES, nb } from "@/data/home-joy";

export const metadata: Metadata = {
  title: "Cases",
  description:
    "Cases e prova social: empresas de diferentes setores contam com a BB Brindes para campanhas, eventos e brindes institucionais.",
};

// Cases REAIS do cliente (collection `cases` via getCases, fallback no mock). Os
// cases com foto cadastrada (CASE_FOTOS, 8 dos 19) mostram a foto no card; os demais
// seguem com a faixa de marca (nome do cliente no lugar da foto). .quotes
// (depoimentos) e finalCTA seguem.
export default async function CasesPage() {
  const cases = await getCases();

  return (
    <div className="wrap">
      <div className="crumb">
        <Link href="/">Início</Link>/<span>Cases</span>
      </div>
      <div className="ptitle">
        <h1>Cases e prova social</h1>
        <p>
          Empresas de diferentes setores contam com a BB Brindes para campanhas, eventos e brindes
          institucionais.
        </p>
      </div>

      {/* No desktop vira "blog corrido" (faixa de marca a esquerda, texto ao lado),
          via .cases-blog; a home segue no grid de 3 (.cases puro). F3. */}
      <div className="cases cases-blog">
        {cases.map((c) => (
          <article className="case case-text" id={c.slug} key={c.slug}>
            {c.imagem ? (
              <div className="ph ph-foto">
                <img src={imgSrc(c.imagem)} alt={`${c.cliente}: ${c.titulo}`} loading="lazy" />
              </div>
            ) : (
              <div className="ph ph-brand">
                <span className="cli">{c.cliente}</span>
              </div>
            )}
            <div className="bd">
              {c.segmento && <small>{c.segmento}</small>}
              <h3>{nb(c.titulo)}</h3>
              {c.resumo && <p className="case-resumo">{c.resumo}</p>}
            </div>
          </article>
        ))}
      </div>

      <div className="quotes">
        {QUOTES.map(([texto, autor]) => (
          <div className="qt" key={autor}>
            <Icon name="quote" />
            <div>
              <p>{texto}</p>
              <span>{autor}</span>
            </div>
          </div>
        ))}
      </div>

      <FinalCta />
    </div>
  );
}
