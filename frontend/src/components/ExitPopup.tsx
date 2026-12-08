"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Icon from "@/components/Icon";
import { useCart, coresDoItem } from "@/lib/cart";
import { WA } from "@/data/home-joy";

// Popup de saida (exit-intent) + orcamento abandonado. Espelha o mockup da Joy
// (BB-Brindes_Mockup-Site, 28/10) = FB-5 da reuniao. Regras/envio ficam no backend
// (FB-7 Leads2b); aqui so a "cara" + o gatilho. Aparece 1x por sessao.
//  - gatilho Voltar (desktop/mobile): intercepta o botao voltar (pushState+popstate);
//  - gatilho mouse (desktop): so saida RAPIDA pela borda de cima, apos ~5s na pagina;
//  - gatilho touch (mobile): 60s na pagina;
//  - na ultima etapa (/orcamento) com itens: NAO oferece WhatsApp, empurra a pessoa
//    a finalizar o form (que vira lead no CRM/Leads2b), para nao vazar o lead;
//  - nas demais paginas com itens: CTA fecha pelo WhatsApp com a lista montada;
//  - sem itens: opt-in curto (nome + e-mail) com consentimento LGPD.

const SESSION_KEY = "bb_pop";
const fmt = (n: number) => n.toLocaleString("pt-BR");

export default function ExitPopup() {
  const { itens } = useCart();
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const jaDisparou = useRef(false);

  // "Ultima etapa" = pagina de orcamento (o form que vira lead no CRM/Leads2b).
  // usePathname ja vem SEM o basePath do Pages; normaliza a barra final
  // (trailingSlash:true no next.config faz a URL terminar em "/").
  const naUltimaEtapa = (pathname || "").replace(/\/+$/, "") === "/orcamento";

  function abrir() {
    if (jaDisparou.current) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) {
        jaDisparou.current = true;
        return;
      }
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // sessionStorage indisponivel (ex. navegacao privada): mostra 1x por mount
    }
    jaDisparou.current = true;
    setAberto(true);
  }

  const fechar = () => setAberto(false);

  // Gatilhos domados: so dispara em saida DELIBERADA.
  //  - botao Voltar: pushState + popstate (o 1o "voltar" abre o popup; o 2o sai);
  //  - mouse (desktop): so se o cursor sair RAPIDO pela borda de cima, apos ~5s
  //    (nao dispara ao subir devagar p/ clicar numa aba ou na seta de voltar);
  //  - touch (mobile): fallback por tempo (60s).
  useEffect(() => {
    // Voltar (back button): empurra 1 entrada e escuta o popstate.
    let pushed = false;
    try {
      window.history.pushState(null, "", window.location.href);
      pushed = true;
    } catch {
      // history indisponivel: segue so com os outros gatilhos
    }
    const onPop = () => abrir();
    if (pushed) window.addEventListener("popstate", onPop);

    // Mouse domado: saida rapida pela borda de cima, apos armar (~5s).
    let armado = false;
    const armar = setTimeout(() => {
      armado = true;
    }, 5000);
    let ultimoY = 0;
    let ultimoT = 0;
    const onMove = (e: MouseEvent) => {
      ultimoY = e.clientY;
      ultimoT = e.timeStamp;
    };
    const onMouseOut = (e: MouseEvent) => {
      if (!armado) return;
      if (e.relatedTarget) return; // foi para outro elemento, nao saiu da janela
      if (e.clientY > 0) return; // nao saiu pela borda de cima
      const dt = e.timeStamp - ultimoT;
      const vy = dt > 0 ? (e.clientY - ultimoY) / dt : 0; // px/ms (negativo = subindo)
      if (vy > -0.35) return; // subiu devagar: provavelmente indo p/ aba, ignora
      abrir();
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseout", onMouseOut);

    // Touch (mobile): fallback por tempo.
    let t: ReturnType<typeof setTimeout> | undefined;
    if (window.matchMedia("(pointer:coarse)").matches) {
      t = setTimeout(abrir, 60000);
    }

    return () => {
      if (pushed) window.removeEventListener("popstate", onPop);
      clearTimeout(armar);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseout", onMouseOut);
      if (t) clearTimeout(t);
    };
  }, []);

  // Fecha no Esc quando aberto.
  useEffect(() => {
    if (!aberto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aberto]);

  const temItens = itens.length > 0;
  const waCart =
    WA +
    "?text=" +
    encodeURIComponent(
      "Olá! Quero fechar este orçamento:\n" +
        itens
          .map((it) => {
            const cores = coresDoItem(it);
            const qs = it.qtds.filter((n) => n > 0).map(fmt).join(" / ");
            return `• ${it.nome}: ${qs} un.${cores ? ` (${cores})` : ""}`;
          })
          .join("\n"),
    );

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setEnviado(true);
    setTimeout(fechar, 2200);
  }

  return (
    <>
      <div
        className={`scrim${aberto ? " on" : ""}`}
        onClick={fechar}
        aria-hidden="true"
      />
      <div
        className={`pop${aberto ? " on" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Aviso"
      >
        {enviado ? (
          <>
            <span className="eyebrow">Pronto</span>
            <h3>Recebemos seu contato</h3>
            <p>Em breve um especialista fala com você.</p>
          </>
        ) : temItens && naUltimaEtapa ? (
          <>
            <button className="xbtn" onClick={fechar} aria-label="Fechar">
              <Icon name="x" />
            </button>
            <span className="eyebrow">Falta pouco</span>
            <h3>Finalize seu orçamento</h3>
            <p>
              Você já montou {itens.length} {itens.length > 1 ? "itens" : "item"}.
              Conclua aqui que o time comercial recebe tudo e volta com preço e
              prazo.
            </p>
            <button className="btn btn-deep btn-lg btn-block" onClick={fechar}>
              Finalizar meu orçamento
            </button>
          </>
        ) : temItens ? (
          <>
            <button className="xbtn" onClick={fechar} aria-label="Fechar">
              <Icon name="x" />
            </button>
            <span className="eyebrow">Seu orçamento ficou pela metade</span>
            <h3>Fechamos pelo WhatsApp?</h3>
            <p>
              Você montou {itens.length} {itens.length > 1 ? "itens" : "item"}. Um
              especialista recebe a lista e responde com a proposta.
            </p>
            <a
              className="btn btn-wa btn-lg btn-block"
              href={waCart}
              target="_blank"
              rel="noopener"
            >
              <Icon name="brand-whatsapp" />
              Enviar orçamento pelo WhatsApp
            </a>
          </>
        ) : (
          <>
            <button className="xbtn" onClick={fechar} aria-label="Fechar">
              <Icon name="x" />
            </button>
            <span className="eyebrow">Antes de sair</span>
            <h3>Receba o catálogo e as datas de produção do ano</h3>
            <p>
              Um especialista entra em contato só para ajudar com o seu próximo
              brinde.
            </p>
            <form onSubmit={onSubmit} noValidate>
              <div className="fld">
                <label>Nome</label>
                <input required />
              </div>
              <div className="fld">
                <label>E-mail corporativo</label>
                <input type="email" required />
              </div>
              <label className="lgpd">
                <input type="checkbox" required />
                <span>
                  Concordo em receber contato da BB Brindes e com a{" "}
                  <a href="#">Política de Privacidade</a> (LGPD).
                </span>
              </label>
              <button className="btn btn-deep btn-lg btn-block">
                Quero receber
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );
}
