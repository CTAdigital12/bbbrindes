"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCart, somaQtds, coresDoItem, coresImprEfetiva, CROMIA } from "@/lib/cart";
import {
  aplicarCadastro,
  buscarCadastro,
  chaveDosSlugs,
  minimoDoItem,
  problemaDoItem,
  problemaQuantidade,
  type Cadastro,
} from "@/lib/validarCarrinho";
import {
  ID_ACEITE,
  ID_CAMPO,
  ID_RESUMO,
  faixasSemCores,
  idAvisoItem,
  idQuantidade,
  lerRascunho,
  limparRascunho,
  listarPendencias,
  motivoRemover,
  primeiroCampoComErro,
  salvarRascunho,
  semCorBase,
  temOutroItemValido,
  validarCampos,
  type FormOrcamento,
} from "@/lib/orcamento-form";
import { imgSrc } from "@/lib/asset";
import { WA } from "@/data/home-joy";
import { mascaraTelefone } from "@/lib/mask";
import { lerUtm } from "@/lib/utm";
import Icon from "@/components/Icon";
import SeletorCoresImpressao from "@/components/SeletorCoresImpressao";

// Pagina de orcamento espelhando a funcao orcamento() do mockup funcional da
// Joy, com as classes verbatim do design-system.css (.empty, .ptitle, .orc, .list, .oi,
// .step, .warn, .steps, .stp, .form, .fld, .row2, .secure). Carrinho de
// ORCAMENTO: sem preco nem pagamento. O minimo e POR PRODUTO (item.quantidadeMinima,
// gravado no ADD), com fallback 100 para item antigo do localStorage sem o campo
// (lib/validarCarrinho: minimoDoItem). O envio faz POST em /api/orcamento (FB-7); so
// no sucesso salva o snapshot em "bbbrindes:ultimo-pedido", limpa o carrinho e vai
// para a confirmacao. Na falha mantem o carrinho e oferece o WhatsApp, para nao
// perder o lead.
//
// REDES DE SEGURANCA DO PEDIDO (um item errado derruba o pedido INTEIRO no CRM):
//  - quantidade: item sem nenhuma faixa preenchida ou com faixa abaixo do minimo
//    trava o envio (nunca mais vai quantidade 0);
//  - cores de impressao: toda faixa com quantidade precisa de escolha (faixasSemCores);
//  - cadastro atual: os itens sao conferidos contra o cadastro AO VIVO do produto
//    (lib/validarCarrinho). Item com cor que nao existe mais, sem a cor da tampa ou
//    de produto removido fica marcado e trava o envio ate ser refeito ou removido.
//    Se a consulta falhar, ninguem e bloqueado (falha aberta).
//
// NINGUEM PODE ACHAR QUE ENVIOU SEM TER ENVIADO: todo clique que nao envia mostra, no
// topo do formulario, o resumo "Seu pedido ainda NAO foi enviado" com a lista do que
// falta (cada linha leva ate o ponto a resolver) e a tela vai ate ele. Cada campo com
// problema mostra o proprio texto de erro, e o item que trava o envio traz o botao de
// remover no proprio aviso. As regras puras moram em lib/orcamento-form.

const fmt = (n: number) => n.toLocaleString("pt-BR");

// Por quanto tempo uma consulta do cadastro vale antes de ser refeita no envio.
const VALIDADE_CADASTRO_MS = 2 * 60 * 1000;

// Respiro, em px, entre o pe do formulario preso na rolagem e a borda de baixo da tela.
const FOLGA_PE_FORM = 16;

// Leva a tela ate o elemento `id` (campo, seletor ou aviso de item) e poe o foco
// nele, pra o cliente resolver a pendencia sem precisar procurar. No-op onde
// scrollIntoView nao existe (teste/jsdom).
function irPara(id: string) {
  const el = typeof document !== "undefined" ? document.getElementById(id) : null;
  if (!el) return;
  if (typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  el.focus({ preventScroll: true });
}

// Base do backend (mesmo padrao de lib/payload.ts): em producao a var e inlinada
// no build pelo deploy.yml (Railway); sem ela, cai no localhost do dev.
const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

type Form = FormOrcamento;

// Passos "O que acontece depois" (steps() do mockup).
const PASSOS: [string, string][] = [
  ["Você envia", "O pedido chega ao time comercial com todos os itens."],
  ["Especialista retorna", "Com preço, prazo de produção e frete."],
  ["Você aprova a arte", "Layout com a sua marca antes da produção."],
  ["Produzimos e entregamos", "Na fábrica da BB, para todo o Brasil."],
];

export default function OrcamentoPage() {
  const { itens, alterarQuantidade, definirCoresImpressao, atualizarItens, remover, limpar } =
    useCart();
  const router = useRouter();
  const [form, setForm] = useState<Form>({ nome: "", empresa: "", telefone: "", email: "" });
  // Rascunho do formulario (sessionStorage): os 4 campos sobrevivem a sair e voltar
  // na mesma aba. O aceite NAO entra: tem que ser marcado de novo. `rascunhoLido`
  // evita gravar o formulario vazio por cima do rascunho antes de ele ser lido.
  const [rascunhoLido, setRascunhoLido] = useState(false);
  useEffect(() => {
    const salvo = lerRascunho();
    if (salvo) setForm(salvo);
    setRascunhoLido(true);
  }, []);
  useEffect(() => {
    if (rascunhoLido) salvarRascunho(form);
  }, [form, rascunhoLido]);
  const [consentimento, setConsentimento] = useState(false);
  // Honeypot: campo escondido que humano nao preenche; se vier com valor, o
  // backend descarta sozinho. Fica no estado so para mandar no corpo.
  const [website, setWebsite] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  // Ja houve tentativa de envio: liga o resumo do que falta e os erros de campo, que
  // dai em diante acompanham o que o cliente corrige. Os avisos por item aparecem sempre.
  const [tentouEnviar, setTentouEnviar] = useState(false);
  // Conta os cliques que NAO enviaram. Cada um dispara o efeito que leva a tela ate o
  // resumo e poe o foco (id em focoRef; null = foco no proprio resumo).
  const [bloqueios, setBloqueios] = useState(0);
  const focoRef = useRef<string | null>(null);
  // O <form>, para medir a altura dele (ver "formulario preso pelo pe" mais abaixo).
  const formRef = useRef<HTMLFormElement | null>(null);
  // Cadastro ATUAL dos produtos do carrinho (null = ainda nao consultado ou consulta
  // falhou: nesse caso nada e bloqueado por ele).
  const [cadastro, setCadastro] = useState<Cadastro | null>(null);
  const consultaRef = useRef<{
    slugs: Set<string>;
    quando: number;
    promessa: Promise<Cadastro | null>;
  } | null>(null);

  const total = itens.reduce((a, i) => a + somaQtds(i.qtds), 0);

  // Consulta o cadastro dos slugs pedidos, reaproveitando a consulta recente que ja
  // cobre esses slugs (evita uma chamada por clique ou por item removido). Consulta
  // que falhou nao fica guardada: a proxima tentativa refaz. Nunca lanca (null =
  // falha aberta).
  const obterCadastro = useCallback((slugs: string[]): Promise<Cadastro | null> => {
    const pedidos = chaveDosSlugs(slugs).split(",").filter(Boolean);
    const atual = consultaRef.current;
    if (
      atual &&
      Date.now() - atual.quando < VALIDADE_CADASTRO_MS &&
      pedidos.every((s) => atual.slugs.has(s))
    ) {
      return atual.promessa;
    }
    const promessa: Promise<Cadastro | null> = buscarCadastro(pedidos).then((resultado) => {
      if (!resultado && consultaRef.current?.promessa === promessa) consultaRef.current = null;
      return resultado;
    });
    consultaRef.current = { slugs: new Set(pedidos), quando: Date.now(), promessa };
    return promessa;
  }, []);

  // Ao abrir a pagina (e quando o conjunto de produtos muda), confere o carrinho
  // contra o cadastro atual: marca os itens a atualizar ja na lista e sincroniza no
  // item o que nao depende de escolha do cliente (impressao e minimo do produto).
  const chaveSlugs = useMemo(() => chaveDosSlugs(itens.map((i) => i.produtoSlug)), [itens]);
  useEffect(() => {
    if (!chaveSlugs) return;
    let vivo = true;
    void obterCadastro(chaveSlugs.split(",")).then((cad) => {
      if (!vivo || !cad) return;
      setCadastro(cad);
      atualizarItens((it) => aplicarCadastro(it, cad));
    });
    return () => {
      vivo = false;
    };
  }, [chaveSlugs, obterCadastro, atualizarItens]);

  // Problemas por item (mesmo indice de `itens`), recalculados a cada render.
  const problemasCadastro = itens.map((it) => problemaDoItem(it, cadastro));
  const problemasQtd = itens.map((it) => problemaQuantidade(it));

  // Depois da 1a tentativa de envio, os erros acompanham o estado atual (somem assim
  // que o cliente corrige). Antes dela nada e marcado, pra nao acusar quem ainda esta
  // preenchendo.
  // Texto de erro de cada campo do formulario.
  const erros = tentouEnviar ? validarCampos(form) : {};
  // Faixas (item k, slot) com quantidade e SEM escolha de cores de impressao, pra
  // marcar o seletor em erro. Chave: `${k}-${slot}`.
  const errosCores = tentouEnviar ? faixasSemCores(itens) : {};
  const erroConsent = tentouEnviar && !consentimento;
  // Tudo o que trava o envio agora, em frases: e o conteudo do resumo.
  const pendencias = tentouEnviar
    ? listarPendencias({ form, consentimento, itens, cadastro })
    : [];
  const bloqueado = pendencias.length > 0;

  function setCampo<K extends keyof Form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  // Um clique que NAO enviou: dispara o efeito abaixo. `idFoco` = campo do formulario
  // que recebe o foco (o primeiro com problema); null = o foco vai para o resumo.
  function sinalizarBloqueio(idFoco: string | null) {
    focoRef.current = idFoco;
    setBloqueios((n) => n + 1);
  }

  // Depois de um clique que nao enviou: poe o foco no primeiro campo com problema (ou
  // no resumo) e garante o resumo "Seu pedido ainda NAO foi enviado" DENTRO da tela.
  // Antes a pagina rolava ate o item e, no celular e no notebook, o aviso do
  // formulario e o botao saiam da tela: a pessoa nao via que o pedido nao tinha ido.
  useEffect(() => {
    if (bloqueios === 0) return;
    const resumo = document.getElementById(ID_RESUMO);
    if (!resumo) return;
    const campo = focoRef.current ? document.getElementById(focoRef.current) : null;
    (campo ?? resumo).focus({ preventScroll: true });
    // So rola o necessario. O resumo manda: ele tem que ficar inteiro na tela, abaixo
    // do cabecalho fixo (a altura livre vem do scroll-margin-top do resumo no CSS). Se
    // sobrar espaco, a tela desce ate mostrar tambem o campo em foco e o texto de erro
    // dele, sem nunca empurrar o resumo para fora.
    const r = resumo.getBoundingClientRect();
    const topoLivre = parseFloat(window.getComputedStyle(resumo).scrollMarginTop) || 0;
    const folga = 16;
    let delta = 0;
    if (r.top < topoLivre) {
      delta = r.top - topoLivre;
    } else {
      const erroDoCampo = campo ? document.getElementById(`${campo.id}-erro`) : null;
      const base = Math.max(
        r.bottom,
        (erroDoCampo ?? campo)?.getBoundingClientRect().bottom ?? 0,
      );
      if (base + folga > window.innerHeight) {
        delta = Math.min(base + folga - window.innerHeight, r.top - topoLivre);
      }
    }
    if (delta !== 0 && typeof window.scrollBy === "function") {
      window.scrollBy({ top: delta, behavior: "smooth" });
    }
  }, [bloqueios]);

  // FORMULARIO PRESO PELO PE. No desktop o formulario fica preso na rolagem (sticky,
  // top 140px no CSS). Depois de uma tentativa de envio ele ganha uma caixa embaixo do
  // botao ("Tudo certo agora" ou a falha do envio) e, em notebook, passa da altura da
  // tela: preso pelo topo, o botao e a caixa ficavam abaixo da dobra e rolar nao
  // resolvia (ele acompanha a rolagem). Entao, sem pendencias, medimos a altura dele e
  // o CSS (.orc-form-pe) sobe o ponto em que ele se prende ate o PE caber na tela. Onde
  // ele ja cabe nada muda (continua em 140px), e no celular ele nem e preso.
  //
  // A caixa "Tudo certo agora" ocupa o lugar da linha "Seus dados vao so para o time
  // comercial" e e mais alta que ela. Essa diferenca (--orc-form-extra) vira margem
  // negativa embaixo: o cartao cresce para baixo, por cima do respiro que ja existe
  // antes do rodape, sem mudar a altura da pagina nem o ponto em que o formulario
  // solta no fim da lista. Com isso o botao fica na MESMA posicao do formulario de
  // sempre (ou mais alto) em qualquer ponto da rolagem.
  const prenderPeloPe = itens.length > 0 && tentouEnviar && !bloqueado;
  // Tudo resolvido depois de uma tentativa e nada em andamento: falta so clicar.
  const tudoCerto = tentouEnviar && !bloqueado && !enviando && !erroEnvio;
  const medirForm = useCallback(() => {
    const el = formRef.current;
    if (!el) return;
    const pe = el.querySelector<HTMLElement>(".orc-pe");
    const certo = pe?.querySelector<HTMLElement>(".orc-aviso.ok");
    const linha = pe?.querySelector<HTMLElement>(".secure");
    let extra = pe && certo && linha ? Math.max(0, pe.offsetHeight - linha.offsetHeight) : 0;
    // O cartao nunca encosta no rodape: o que nao couber no respiro fica na altura normal.
    const grade = el.parentElement;
    const rodape = document.querySelector("footer");
    if (extra > 0 && grade && rodape) {
      const respiro =
        rodape.getBoundingClientRect().top - grade.getBoundingClientRect().bottom - FOLGA_PE_FORM;
      extra = Math.min(extra, Math.max(0, respiro));
    }
    // Arredonda para cima: o botao nunca fica acima de onde estaria no formulario de sempre.
    el.style.setProperty("--orc-form-extra", `${Math.ceil(extra)}px`);
    const livre = window.innerHeight - el.offsetHeight - FOLGA_PE_FORM;
    el.style.setProperty("--orc-form-livre", `${Math.round(livre)}px`);
  }, []);
  useEffect(() => {
    const el = formRef.current;
    if (!prenderPeloPe || !el) return;
    medirForm();
    window.addEventListener("resize", medirForm);
    // A altura muda quando a caixa de baixo aparece ou some (e com o texto dela).
    const obs = typeof ResizeObserver === "function" ? new ResizeObserver(medirForm) : null;
    obs?.observe(el);
    return () => {
      window.removeEventListener("resize", medirForm);
      obs?.disconnect();
      el.style.removeProperty("--orc-form-livre");
      el.style.removeProperty("--orc-form-extra");
    };
  }, [prenderPeloPe, medirForm]);

  // Falha do envio (rede ou recusa do backend): garante o aviso dentro da tela. Mede
  // o formulario ANTES de rolar, ja com a caixa de falha: se ele esta preso, o pe sobe
  // e a caixa aparece sem rolar; se nao esta, a rolagem abaixo traz a caixa.
  useEffect(() => {
    if (!erroEnvio) return;
    medirForm();
    const el = document.getElementById("orc-falha");
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [erroEnvio, medirForm]);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (itens.length === 0 || enviando) return;
    setTentouEnviar(true);
    const errosCampos = validarCampos(form);
    const camposOk = Object.keys(errosCampos).length === 0;
    // Trava obrigatoria: todo item precisa de quantidade (1a faixa no minimo do
    // produto; opcionais, se preenchidas, tambem). Nunca vai quantidade 0.
    const qtdOk = !itens.some((it) => problemaQuantidade(it));
    // Trava obrigatoria: nenhuma faixa com quantidade pode ir sem a escolha de cores
    // de impressao.
    const coresOk = Object.keys(faixasSemCores(itens)).length === 0;
    // Rede: nenhum composto pode ir sem a cor da base (garrafa). Pega item antigo
    // salvo no localStorage antes do fix da PDP (ver semCorBase).
    const corBaseOk = !itens.some(semCorBase);
    // Rede: item que o cadastro atual ja acusou (consulta feita ao abrir a pagina).
    const cadastroOk = !itens.some((it) => problemaDoItem(it, cadastro));
    // LGPD obrigatorio: sem o aceite (consentimento) o envio tambem nao passa.
    if (!camposOk || !consentimento || !qtdOk || !coresOk || !corBaseOk || !cadastroOk) {
      // Nada foi enviado: mostra o resumo do que falta e leva a tela ate ele.
      const campo = primeiroCampoComErro(errosCampos);
      sinalizarBloqueio(campo ? ID_CAMPO[campo] : null);
      return;
    }

    setEnviando(true);
    setErroEnvio(null);

    // REDE DO CADASTRO ATUAL: reconfere os itens contra o cadastro ao vivo (a mesma
    // consulta que o robo do CRM faz) logo antes de enviar. Reaproveita a consulta
    // recente; se ela falhar, segue sem bloquear (falha aberta). O que nao depende de
    // escolha do cliente (impressao e minimo do produto) e sincronizado no item, e as
    // travas de quantidade e de cores de impressao rodam de novo sobre o item ja
    // sincronizado, pra nada sair diferente do que o cadastro aceita.
    let itensEnvio = itens;
    const cad = await obterCadastro(itens.map((i) => i.produtoSlug));
    if (cad) {
      setCadastro(cad);
      itensEnvio = itens.map((it) => aplicarCadastro(it, cad));
      atualizarItens((it) => aplicarCadastro(it, cad));
      const cadOk = !itensEnvio.some((it) => problemaDoItem(it, cad));
      const qtdOk2 = !itensEnvio.some((it) => problemaQuantidade(it));
      const coresOk2 = Object.keys(faixasSemCores(itensEnvio)).length === 0;
      if (!cadOk || !qtdOk2 || !coresOk2) {
        // Nada foi enviado: o carrinho ja foi sincronizado acima, entao o resumo
        // passa a listar o que o cadastro atual acusou.
        setEnviando(false);
        sinalizarBloqueio(null);
        return;
      }
    }
    // O endpoint /api/orcamento (backend) espera cada item como { nome, cor,
    // quantidade } e descarta o que nao tiver quantidade numerica. Com o novo
    // modelo (cores base x acessorio + ate 3 faixas de quantidade), mapeamos cada
    // item para UMA linha por faixa, com `cor` = texto das cores ("Garrafa preto -
    // Tampa creme"). Alem do `cor` combinado, mandamos `corBase` e `corAcessorio`
    // (labels separados da garrafa e da tampa) pro n8n conseguir casar garrafa x
    // tampa sem reparsear o texto; ficam undefined quando o item nao tem. Assim o
    // lead continua valido e sem perder as faixas (o total do backend soma todas).
    // "website" e o honeypot.
    const itensLead = itensEnvio.flatMap((it) => {
      const cor = coresDoItem(it) || undefined;
      // Mantem o slot de cada faixa pra alinhar a escolha de cores de impressao. So
      // faixa com quantidade > 0 vira linha: NUNCA vai quantidade 0 (o robo do CRM
      // rejeita e o pedido se perde). Item sem faixa ja foi barrado acima.
      const faixas = it.qtds.map((q, slot) => ({ q, slot })).filter(({ q }) => q > 0);
      return faixas.map(({ q, slot }) => {
        const efetiva = coresImprEfetiva(it, slot);
        const ehCromia = efetiva === CROMIA;
        return {
          produtoSlug: it.produtoSlug,
          nome: it.nome,
          cor,
          // Labels separados da garrafa (base) e da tampa (acessorio), alem do `cor`
          // combinado. `undefined` quando o item nao tem (produto de cor unica ou
          // sem acessorio): nunca mandamos string vazia.
          corBase: it.corBase,
          corAcessorio: it.corAcessorio,
          quantidade: q,
          // Numero de cores de impressao da faixa (0 = sem impressao). Quando a faixa
          // e Cromia nao ha numero de cores: coresImpressao vai null e cromia vai true.
          // O envio so passa quando toda faixa tem escolha (faixasSemCores); o `?? 0` e
          // so rede de seguranca pras demais.
          coresImpressao: ehCromia ? null : efetiva ?? 0,
          cromia: ehCromia,
          codigoSite: it.codigoSite,
        };
      });
    });
    // "utm" vem dos UTMs persistidos (ou {} se nao houver); o backend trata a
    // ausencia, entao mandar vazio e ok.
    const corpo = { solicitante: form, itens: itensLead, consentimento: true, website, utm: lerUtm() };

    try {
      const res = await fetch(`${BACKEND}/api/orcamento`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const json: { ok?: boolean; erro?: string } | null = await res
        .json()
        .catch(() => null);

      if (res.ok && json?.ok) {
        // So no sucesso: snapshot pra tela de confirmacao, limpa e navega.
        const resumo = { solicitante: form, itens: itensEnvio, total };
        // O pedido JA FOI ACEITO pelo backend. O retrato e opcional (a confirmacao
        // funciona sem ele), entao a falha ao grava-lo (cota do navegador cheia,
        // armazenamento bloqueado) nao pode virar "erro de envio": a pessoa veria o
        // aviso de falha com o pedido ja enviado e mandaria de novo, em dobro.
        try {
          window.localStorage.setItem("bbbrindes:ultimo-pedido", JSON.stringify(resumo));
        } catch {
          // Sem o retrato novo, tira o antigo pra confirmacao nao mostrar outro pedido.
          try {
            window.localStorage.removeItem("bbbrindes:ultimo-pedido");
          } catch {
            // armazenamento indisponivel: segue sem retrato
          }
        }
        limpar();
        // Pedido enviado: o rascunho do formulario nao e mais necessario.
        limparRascunho();
        router.push("/orcamento/sucesso");
        return;
      }

      // Validacao (400), rate-limit (429) ou falha de entrega (502): mantem o
      // carrinho e mostra o erro com o caminho do WhatsApp. Quando o backend manda o
      // motivo em `erro` (texto em portugues, ex.: quantidade zerada), e ele que o
      // cliente ve.
      const motivo = typeof json?.erro === "string" ? json.erro.trim() : "";
      setErroEnvio(motivo || "Não foi possível enviar agora. Tente de novo em instantes.");
      setEnviando(false);
    } catch {
      // Erro de rede: mantem o carrinho e oferece o WhatsApp.
      setErroEnvio("Não foi possível enviar agora. Verifique a conexão ou fale no WhatsApp.");
      setEnviando(false);
    }
  }

  // ---------- Vazio ----------
  if (itens.length === 0) {
    return (
      <div className="wrap">
        <div className="ptitle">
          <h1>Meu orçamento</h1>
        </div>
        <div className="empty">
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: "50%",
              background: "#e8f0da",
              display: "grid",
              placeItems: "center",
              margin: "0 auto 14px",
              color: "var(--deep)",
            }}
          >
            <Icon name="shopping-bag" className="big" />
          </div>
          <h3 style={{ margin: "0 0 6px", fontSize: 20 }}>Seu orçamento está vazio</h3>
          <p style={{ color: "var(--muted)", margin: "0 0 18px" }}>
            Escolha os brindes e as quantidades. O especialista retorna com a proposta.
          </p>
          <Link className="btn btn-cta btn-lg" href="/catalogo">
            Ir para o catálogo
            <Icon name="arrow-right" />
          </Link>
        </div>
      </div>
    );
  }

  // ---------- Com itens ----------
  return (
    <div className="wrap">
      <div className="crumb">
        <Link href="/">Início</Link>/<span>Orçamento</span>
      </div>

      <div className="ptitle">
        <h1>Meu orçamento</h1>
        <p>
          {itens.length} {itens.length === 1 ? "produto" : "produtos"} · {fmt(total)} unidades.
          Revise as quantidades e envie: um especialista retorna com a proposta.
        </p>
      </div>

      <div className="orc">
        <div>
          <div className="list">
            {itens.map((it, k) => {
              const src = imgSrc(it.imagem);
              const cores = coresDoItem(it);
              // Minimo POR PRODUTO (gravado no ADD); fallback 100 pra item antigo.
              const minItem = minimoDoItem(it);
              // Item que precisa SAIR da lista pra o pedido poder ir: nao bate com o
              // cadastro atual do produto (cor que nao existe mais, falta a cor da
              // tampa, produto removido) ou esta sem a cor da base. Trava o envio.
              const problemaCad = problemasCadastro[k];
              const motivo = motivoRemover(it, cadastro);
              // Ja existe na lista o mesmo produto em ordem (a pessoa refez o item pela
              // pagina do produto): so falta remover este.
              const jaRefeito = !!motivo && temOutroItemValido(itens, k, cadastro);
              // Mesma regra de minimo das 3 faixas: a 1a (obrigatoria) e qualquer
              // opcional preenchida precisam ser >= minItem. "vazio" = nenhuma faixa
              // preenchida. Qualquer um dos dois TRAVA o envio. Em item que precisa
              // sair o aviso de quantidade nao aparece: remover resolve tudo.
              const problemaQtd = motivo ? null : problemasQtd[k];
              // Produto com impressao configuravel (numero de cores OU Cromia): define
              // se cada faixa ganha, ao lado do campo de quantidade, o dropdown de cores.
              const temImpr = (it.coresImpressaoMax ?? 0) >= 1 || !!it.temCromia;
              return (
                <div
                  className="oi"
                  id={`oi-${k}`}
                  key={`${it.produtoSlug}-${it.corBase ?? ""}-${it.corAcessorio ?? ""}-${k}`}
                >
                  <Link href={`/produto/${it.produtoSlug}`} aria-label={it.nome}>
                    {src ? (
                      <img src={src} alt="" />
                    ) : (
                      <span
                        style={{
                          display: "block",
                          width: 96,
                          height: 96,
                          borderRadius: 16,
                          background: "var(--g-card)",
                        }}
                      />
                    )}
                  </Link>
                  <div className="oi-main">
                    <div className="oi-head">
                      <b>{it.nome}</b>
                      <button
                        type="button"
                        className="oi-remover"
                        onClick={() => remover(k)}
                        aria-label={`Remover ${it.nome}`}
                      >
                        <Icon name="trash" />
                        Remover
                      </button>
                    </div>
                    <small>
                      {it.codigoSite ? `Cód. ${it.codigoSite} · ` : ""}
                      {cores ? `${cores} · ` : ""}personalização na proposta
                    </small>
                    {motivo && (
                      <Aviso id={idAvisoItem(k)} alerta>
                        <b>Este item trava o envio do pedido.</b>
                        <span>
                          {problemaCad
                            ? problemaCad.mensagem
                            : "Este item está sem a cor da base. Remova este item para conseguir enviar."}{" "}
                          {motivo === "produto"
                            ? ""
                            : jaRefeito
                              ? "O mesmo produto já está na sua lista com as cores certas: é só remover este item antigo."
                              : "Se ainda quiser o produto, escolha as cores de novo na página dele."}
                        </span>
                        <div className="orc-aviso-acoes">
                          <button
                            type="button"
                            className="btn btn-deep btn-sm"
                            onClick={() => remover(k)}
                            aria-label={`Remover este item: ${it.nome}`}
                          >
                            <Icon name="trash" />
                            Remover este item
                          </button>
                          {motivo !== "produto" && !jaRefeito && (
                            // Um clique: tira o item antigo E leva pra pagina do produto.
                            // Sem o remover, o item antigo ficava na lista travando o
                            // envio mesmo depois de a pessoa refazer o produto.
                            <Link href={`/produto/${it.produtoSlug}`} onClick={() => remover(k)}>
                              Remover e escolher as cores de novo
                            </Link>
                          )}
                        </div>
                      </Aviso>
                    )}
                    {problemaQtd && (
                      <Aviso alerta={tentouEnviar}>
                        {problemaQtd === "vazio"
                          ? `Informe a quantidade deste item (mínimo de ${fmt(minItem)} unidades).`
                          : `Cada quantidade deve ser no mínimo ${fmt(minItem)} unidades.`}
                      </Aviso>
                    )}
                    {/* Faixas pareadas (estilo Mercado Livre): cada linha tem o campo de
                        quantidade e, alinhado ao lado, o dropdown de cores de impressao
                        daquela faixa. As faixas ficam empilhadas na vertical. O dropdown
                        so aparece quando a faixa tem quantidade E o produto aceita
                        impressao (numero de cores OU Cromia); faixa sem escolha fica
                        marcada e trava o envio (faixasSemCores). */}
                    <div className={`oi-faixas${temImpr ? " com-cores" : ""}`}>
                      {temImpr && (
                        <div className="oi-faixas-head" aria-hidden="true">
                          <span>Quantidade</span>
                          <span>Cores de impressão</span>
                        </div>
                      )}
                      {[0, 1, 2].map((slot) => {
                        const q = it.qtds[slot] ?? 0;
                        return (
                          <div className="oi-faixa" key={slot}>
                            <input
                              id={idQuantidade(k, slot)}
                              inputMode="numeric"
                              value={it.qtds[slot] ? it.qtds[slot] : ""}
                              // Campo vazio nao pode parecer preenchido: o texto de
                              // exemplo diz "mín. 100" (antes era so "100", igual a um
                              // valor digitado).
                              placeholder={slot === 0 ? `mín. ${fmt(minItem)}` : "Opcional"}
                              onChange={(e) =>
                                alterarQuantidade(
                                  k,
                                  slot,
                                  parseInt(e.target.value.replace(/\D/g, ""), 10) || 0,
                                )
                              }
                              aria-label={
                                slot === 0
                                  ? `${it.nome}: quantidade obrigatória`
                                  : `${it.nome}: quantidade opcional ${slot + 1}`
                              }
                              aria-invalid={
                                (slot === 0 ? q < minItem : q > 0 && q < minItem) || undefined
                              }
                            />
                            {temImpr && q > 0 && (
                              <SeletorCoresImpressao
                                max={it.coresImpressaoMax ?? 0}
                                valor={coresImprEfetiva(it, slot)}
                                onEscolher={(n) => definirCoresImpressao(k, slot, n)}
                                qtd={q}
                                erro={!!errosCores[`${k}-${slot}`]}
                                compacto
                                semRotulo
                                idGrupo={`impr-${k}-${slot}`}
                                temCromia={it.temCromia}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <Link className="link" href="/catalogo" style={{ marginTop: 14 }}>
            <Icon name="plus" />
            Adicionar mais produtos
          </Link>

          <section className="sec" style={{ paddingTop: 36 }}>
            <div className="shead">
              <div>
                <h2>O que acontece depois</h2>
              </div>
            </div>
            <div className="steps">
              {PASSOS.map((s, i) => (
                <div className="stp" key={s[0]}>
                  <i>{i + 1}</i>
                  <b>{s[0]}</b>
                  <span>{s[1]}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Com pendencias o formulario deixa de ser fixo na rolagem (.orc-form-livre):
            o resumo fica no topo dele e precisa ser alcancado rolando. Sem pendencias,
            depois de uma tentativa, ele volta a ficar preso, mas pelo PE
            (.orc-form-pe): botao e caixa de baixo sempre dentro da tela. */}
        <form
          ref={formRef}
          className={`form${bloqueado ? " orc-form-livre" : prenderPeloPe ? " orc-form-pe" : ""}`}
          onSubmit={enviar}
          noValidate
        >
          {/* RESUMO DO BLOQUEIO: depois de um clique que nao enviou, diz com todas as
              letras que o pedido NAO foi e lista o que falta. Cada linha leva ate o
              ponto a resolver. Acompanha as correcoes (some linha a linha). */}
          {bloqueado && (
            <div id={ID_RESUMO} className="orc-aviso orc-resumo" role="alert" tabIndex={-1}>
              <IconeAlerta />
              <div className="orc-aviso-txt">
                <b>Seu pedido ainda NÃO foi enviado.</b>
                <span>
                  {pendencias.length === 1
                    ? "Falta resolver 1 ponto. Depois clique em enviar de novo:"
                    : `Falta resolver ${pendencias.length} pontos. Depois clique em enviar de novo:`}
                </span>
                <ul>
                  {pendencias.map((p) => (
                    <li key={p.chave}>
                      <a
                        href={`#${p.alvo}`}
                        onClick={(e) => {
                          e.preventDefault();
                          irPara(p.alvo);
                        }}
                      >
                        {p.texto}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <h3>Seus dados</h3>
          {/* Honeypot: fora do fluxo visual e do foco; humano nao enxerga nem
              preenche. Se vier com valor, o backend descarta o envio. */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", top: 0 }}>
            <label htmlFor="f-website">Nao preencha este campo</label>
            <input
              id="f-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <Campo
            id={ID_CAMPO.nome}
            label="Nome"
            autoComplete="name"
            maxLength={80}
            valor={form.nome}
            erro={erros.nome}
            onChange={(v) => setCampo("nome", v)}
          />
          <Campo
            id={ID_CAMPO.empresa}
            label="Empresa"
            autoComplete="organization"
            maxLength={80}
            valor={form.empresa}
            erro={erros.empresa}
            onChange={(v) => setCampo("empresa", v)}
          />
          <Campo
            id={ID_CAMPO.email}
            label="E-mail corporativo"
            tipo="email"
            autoComplete="email"
            maxLength={120}
            valor={form.email}
            erro={erros.email}
            onChange={(v) => setCampo("email", v)}
          />
          <Campo
            id={ID_CAMPO.telefone}
            label="WhatsApp"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(00) 00000-0000"
            maxLength={15}
            mask={mascaraTelefone}
            valor={form.telefone}
            erro={erros.telefone}
            onChange={(v) => setCampo("telefone", v)}
          />

          <label
            style={{
              display: "flex",
              gap: 8,
              alignItems: "flex-start",
              fontSize: 13,
              color: "var(--muted)",
              lineHeight: 1.45,
              margin: "4px 0 14px",
              cursor: "pointer",
            }}
          >
            <input
              id={ID_ACEITE}
              type="checkbox"
              checked={consentimento}
              aria-invalid={erroConsent || undefined}
              aria-describedby={erroConsent ? `${ID_ACEITE}-erro` : undefined}
              style={{ marginTop: 2, accentColor: "var(--deep)" }}
              onChange={(e) => setConsentimento(e.target.checked)}
            />
            <span>
              Li e aceito a{" "}
              <Link href="/politica-de-privacidade" style={{ textDecoration: "underline" }}>
                Política de Privacidade
              </Link>
              .
            </span>
          </label>
          {erroConsent && (
            <div className="fld-erro" id={`${ID_ACEITE}-erro`}>
              <IconeAlerta />
              Para enviar, marque o aceite da Política de Privacidade.
            </div>
          )}

          <button type="submit" className="btn btn-cta btn-lg btn-block" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar pedido de orçamento"}
            {!enviando && <Icon name="arrow-right" />}
          </button>

          {erroEnvio && (
            <Aviso id="orc-falha" alerta>
              <b>Seu pedido NÃO foi enviado.</b>
              <span>{erroEnvio}</span>
              <a href={WA} target="_blank" rel="noopener">
                Falar no WhatsApp
              </a>
            </Aviso>
          )}

          {/* PE DO FORMULARIO. Tudo resolvido depois de um bloqueio: a caixa verde lembra
              que ainda falta clicar. Fica EMBAIXO do botao, no lugar da linha "Seus
              dados vao so...", que continua ali guardando o espaco (as duas dividem a
              mesma celula): assim o botao nao sai do lugar em relacao ao formulario de
              sempre. Ver "formulario preso pelo pe". */}
          <div className="orc-pe">
            {tudoCerto && (
              <Aviso ok>
                <span>
                  Tudo certo agora. Clique em <b>Enviar pedido de orçamento</b> para enviar.
                </span>
              </Aviso>
            )}
            <div
              className="secure"
              aria-hidden={tudoCerto || undefined}
              style={tudoCerto ? { visibility: "hidden" } : undefined}
            >
              <Icon name="lock" />
              Seus dados vão só para o time comercial da BB Brindes.
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// Icone de alerta (triangulo com exclamacao, estilo Tabler como os demais). Fica
// aqui porque components/Icon.tsx e gerado do mockup e nao traz um icone de alerta.
function IconeAlerta() {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 9v4" />
      <path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z" />
      <path d="M12 16h.01" />
    </svg>
  );
}

// Caixa de aviso da /orcamento (.orc-aviso no design-system.css): fundo, icone e
// texto em tamanho legivel, no lugar do texto pequeno de antes. `alerta` anuncia
// para leitor de tela (role="alert"); `ok` e a variante verde de "tudo certo". Com
// `id` a caixa pode receber foco (e para onde o resumo leva).
function Aviso({
  id,
  alerta,
  ok,
  children,
}: {
  id?: string;
  alerta?: boolean;
  ok?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className={`orc-aviso${ok ? " ok" : ""}`}
      role={ok ? "status" : alerta ? "alert" : undefined}
      tabIndex={id ? -1 : undefined}
    >
      {ok ? <Icon name="circle-check" /> : <IconeAlerta />}
      <div className="orc-aviso-txt">{children}</div>
    </div>
  );
}

// Campo do formulario (.fld do mockup): label + input. Quando invalido marca .err e
// mostra o TEXTO do erro logo abaixo, ligado ao input por aria-describedby. O
// [required] fica no input para o A11y, mas a validacao real roda no submit
// (noValidate), igual ao mockup.
function Campo({
  id,
  label,
  valor,
  erro,
  tipo = "text",
  inputMode,
  autoComplete,
  placeholder,
  maxLength,
  mask,
  onChange,
}: {
  id: string;
  label: string;
  valor: string;
  // Texto do erro do campo (undefined = campo ok).
  erro?: string;
  tipo?: string;
  inputMode?: "numeric" | "tel" | "text" | "email";
  autoComplete?: string;
  placeholder?: string;
  // Limite de caracteres do campo (evita input absurdo).
  maxLength?: number;
  // Formatador opcional aplicado a cada digitacao (ex.: mascara de telefone).
  mask?: (v: string) => string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={tipo}
        value={valor}
        required
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={maxLength}
        className={erro ? "err" : undefined}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        onChange={(e) => onChange(mask ? mask(e.target.value) : e.target.value)}
      />
      {erro && (
        <div className="fld-erro" id={`${id}-erro`}>
          <IconeAlerta />
          {erro}
        </div>
      )}
    </div>
  );
}
