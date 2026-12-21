"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useCart,
  somaQtds,
  coresDoItem,
  coresImprEfetiva,
  CROMIA,
  type ItemOrcamento,
} from "@/lib/cart";
import {
  aplicarCadastro,
  buscarCadastro,
  chaveDosSlugs,
  minimoDoItem,
  problemaDoItem,
  problemaQuantidade,
  type Cadastro,
} from "@/lib/validarCarrinho";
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
//  - cores de impressao: toda faixa com quantidade precisa de escolha (validarCores);
//  - cadastro atual: os itens sao conferidos contra o cadastro AO VIVO do produto
//    (lib/validarCarrinho). Item com cor que nao existe mais, sem a cor da tampa ou
//    de produto removido fica marcado e trava o envio ate ser refeito ou removido.
//    Se a consulta falhar, ninguem e bloqueado (falha aberta).

const fmt = (n: number) => n.toLocaleString("pt-BR");

// Por quanto tempo uma consulta do cadastro vale antes de ser refeita no envio.
const VALIDADE_CADASTRO_MS = 2 * 60 * 1000;

// Faixas (item k, slot) com quantidade e SEM escolha de cores de impressao. Chave:
// `${k}-${slot}`. So produto com impressao configuravel (numero de cores OU Cromia)
// entra; sem nada disso a unica opcao e "Sem impressao" e nada trava.
function faixasSemCores(lista: ItemOrcamento[]): Record<string, boolean> {
  const e: Record<string, boolean> = {};
  lista.forEach((it, k) => {
    if ((it.coresImpressaoMax ?? 0) < 1 && !it.temCromia) return;
    it.qtds.forEach((q, slot) => {
      if (q > 0 && coresImprEfetiva(it, slot) === null) e[`${k}-${slot}`] = true;
    });
  });
  return e;
}

// Leva a tela ate o item k da lista (o primeiro com problema), pra o cliente ver o
// aviso sem precisar procurar. No-op onde scrollIntoView nao existe (teste/jsdom).
function rolarAteItem(k: number) {
  const el = typeof document !== "undefined" ? document.getElementById(`oi-${k}`) : null;
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// Base do backend (mesmo padrao de lib/payload.ts): em producao a var e inlinada
// no build pelo deploy.yml (Railway); sem ela, cai no localhost do dev.
const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

type Form = { nome: string; empresa: string; telefone: string; email: string };
type Erros = Partial<Record<keyof Form, boolean>>;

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
  const [erros, setErros] = useState<Erros>({});
  // Faixas (item k, slot) com quantidade e SEM escolha de cores de impressao, pra
  // marcar o seletor em erro e travar o envio. Chave: `${k}-${slot}`.
  const [errosCores, setErrosCores] = useState<Record<string, boolean>>({});
  const [consentimento, setConsentimento] = useState(false);
  const [erroConsent, setErroConsent] = useState(false);
  // Honeypot: campo escondido que humano nao preenche; se vier com valor, o
  // backend descarta sozinho. Fica no estado so para mandar no corpo.
  const [website, setWebsite] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  // Ja houve tentativa de envio: liga os avisos gerais (quantidade, item a atualizar)
  // ao lado do botao. Os avisos por item aparecem sempre.
  const [tentouEnviar, setTentouEnviar] = useState(false);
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
  const temProblemaCadastro = problemasCadastro.some(Boolean);
  const temProblemaQtd = problemasQtd.some(Boolean);

  function setCampo<K extends keyof Form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function validar(): boolean {
    const e: Erros = {};
    if (!form.nome.trim()) e.nome = true;
    if (!form.empresa.trim()) e.empresa = true;
    if (!form.telefone.trim()) e.telefone = true;
    if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) e.email = true;
    setErros(e);
    return Object.keys(e).length === 0;
  }

  // Toda faixa com quantidade > 0 precisa de uma escolha explicita de cores de
  // impressao (so para produtos com impressao configuravel: numero de cores OU
  // Cromia; sem nada disso a unica opcao e "Sem impressao" e nada trava). Marca as
  // faixas sem escolha e devolve false se houver alguma, bloqueando o envio.
  function validarCores(lista: ItemOrcamento[]): boolean {
    const e = faixasSemCores(lista);
    setErrosCores(e);
    return Object.keys(e).length === 0;
  }

  // Indice do primeiro item da lista com algum problema que trava o envio (-1 = nenhum).
  function primeiroItemComProblema(lista: ItemOrcamento[], cad: Cadastro | null): number {
    const semCores = faixasSemCores(lista);
    return lista.findIndex(
      (it, k) =>
        !!problemaDoItem(it, cad) ||
        !!problemaQuantidade(it) ||
        it.qtds.some((_, slot) => semCores[`${k}-${slot}`]),
    );
  }

  // REDE DE SEGURANCA (heuristica): item com cor de acessorio (tampa) preenchida
  // mas SEM cor de base (garrafa) e um composto que escapou sem a cor da garrafa
  // (corBase null derrubava o pedido no CRM). O lugar certo e a PDP, que ja exige a
  // cor da base; isto pega itens antigos salvos no localStorage antes do fix. O
  // ItemOrcamento nao carrega a flag "base obrigatoria", por isso a heuristica (so
  // acusa quando ha tampa mas falta garrafa, nunca produto de 1 seletor). Devolve
  // false e manda o cliente reabrir o produto pra escolher a cor.
  function validarCorBase(): boolean {
    const faltando = itens.some((it) => it.corAcessorio && !it.corBase);
    if (faltando) {
      setErroEnvio(
        "Um dos itens está sem a cor da base. Reabra o produto e escolha a cor antes de enviar.",
      );
      return false;
    }
    return true;
  }

  // Grava a escolha de uma faixa e limpa o erro daquela faixa (se houver).
  function escolherCores(k: number, slot: number, n: number) {
    definirCoresImpressao(k, slot, n);
    const key = `${k}-${slot}`;
    setErrosCores((atual) => {
      if (!atual[key]) return atual;
      const rest = { ...atual };
      delete rest[key];
      return rest;
    });
  }

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (itens.length === 0 || enviando) return;
    setTentouEnviar(true);
    const camposOk = validar();
    // Trava obrigatoria: todo item precisa de quantidade (1a faixa no minimo do
    // produto; opcionais, se preenchidas, tambem). Nunca vai quantidade 0.
    const qtdOk = !itens.some((it) => problemaQuantidade(it));
    // Trava obrigatoria: nenhuma faixa com quantidade pode ir sem a escolha de cores
    // de impressao (marca as faixas em erro).
    const coresOk = validarCores(itens);
    // Rede: nenhum composto pode ir sem a cor da base (garrafa).
    const corBaseOk = validarCorBase();
    // Rede: item que o cadastro atual ja acusou (consulta feita ao abrir a pagina).
    const cadastroOk = !itens.some((it) => problemaDoItem(it, cadastro));
    // LGPD obrigatorio: sem o aceite, bloqueia o envio e marca o checkbox.
    if (!consentimento) setErroConsent(true);
    if (!qtdOk || !coresOk || !cadastroOk) rolarAteItem(primeiroItemComProblema(itens, cadastro));
    if (!camposOk || !consentimento || !qtdOk || !coresOk || !corBaseOk || !cadastroOk) return;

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
      const coresOk2 = validarCores(itensEnvio);
      if (!cadOk || !qtdOk2 || !coresOk2) {
        rolarAteItem(primeiroItemComProblema(itensEnvio, cad));
        setEnviando(false);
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
          // O envio so passa quando toda faixa tem escolha (validarCores); o `?? 0` e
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
        window.localStorage.setItem("bbbrindes:ultimo-pedido", JSON.stringify(resumo));
        limpar();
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
              // Mesma regra de minimo das 3 faixas: a 1a (obrigatoria) e qualquer
              // opcional preenchida precisam ser >= minItem. "vazio" = nenhuma faixa
              // preenchida. Qualquer um dos dois TRAVA o envio.
              const problemaQtd = problemasQtd[k];
              // Item que nao bate com o cadastro atual do produto (cor que nao existe
              // mais, falta a cor da tampa, produto removido): trava o envio.
              const problemaCad = problemasCadastro[k];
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
                    {problemaCad && (
                      <div className="warn on" role="alert">
                        {problemaCad.mensagem}
                        {problemaCad.tipo === "cores" && (
                          <>
                            {" "}
                            <Link
                              href={`/produto/${it.produtoSlug}`}
                              style={{ fontWeight: 700, textDecoration: "underline" }}
                            >
                              Reabrir o produto
                            </Link>
                          </>
                        )}
                      </div>
                    )}
                    {problemaQtd && (
                      <div className="warn on" role={tentouEnviar ? "alert" : undefined}>
                        {problemaQtd === "vazio"
                          ? `Informe a quantidade deste item (mínimo de ${fmt(minItem)} unidades).`
                          : `Cada quantidade deve ser no mínimo ${fmt(minItem)} unidades.`}
                      </div>
                    )}
                    {/* Faixas pareadas (estilo Mercado Livre): cada linha tem o campo de
                        quantidade e, alinhado ao lado, o dropdown de cores de impressao
                        daquela faixa. As faixas ficam empilhadas na vertical. O dropdown
                        so aparece quando a faixa tem quantidade E o produto aceita
                        impressao (numero de cores OU Cromia); faixa sem escolha fica
                        marcada e trava o envio (validarCores). */}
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
                              inputMode="numeric"
                              value={it.qtds[slot] ? it.qtds[slot] : ""}
                              placeholder={slot === 0 ? fmt(minItem) : "Opcional"}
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
                                onEscolher={(n) => escolherCores(k, slot, n)}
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

        <form className="form" onSubmit={enviar} noValidate>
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
            id="f-nome"
            label="Nome"
            autoComplete="name"
            maxLength={80}
            valor={form.nome}
            erro={erros.nome}
            onChange={(v) => setCampo("nome", v)}
          />
          <Campo
            id="f-empresa"
            label="Empresa"
            autoComplete="organization"
            maxLength={80}
            valor={form.empresa}
            erro={erros.empresa}
            onChange={(v) => setCampo("empresa", v)}
          />
          <Campo
            id="f-email"
            label="E-mail corporativo"
            tipo="email"
            autoComplete="email"
            maxLength={120}
            valor={form.email}
            erro={erros.email}
            onChange={(v) => setCampo("email", v)}
          />
          <Campo
            id="f-tel"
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
              type="checkbox"
              checked={consentimento}
              aria-invalid={erroConsent || undefined}
              style={{ marginTop: 2, accentColor: "var(--deep)" }}
              onChange={(e) => {
                setConsentimento(e.target.checked);
                if (e.target.checked) setErroConsent(false);
              }}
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
            <div className="warn on" role="alert">
              Para enviar, marque o aceite da Política de Privacidade.
            </div>
          )}
          {Object.keys(errosCores).length > 0 && (
            <div className="warn on" role="alert">
              Escolha o número de cores de impressão de cada faixa marcada na lista de itens.
            </div>
          )}
          {tentouEnviar && temProblemaQtd && (
            <div className="warn on" role="alert">
              Revise as quantidades na lista de itens: todo item precisa de quantidade, no
              mínimo do produto.
            </div>
          )}
          {tentouEnviar && temProblemaCadastro && (
            <div className="warn on" role="alert">
              Há itens que precisam ser atualizados. Refaça ou remova os itens marcados na
              lista para enviar.
            </div>
          )}

          <button type="submit" className="btn btn-cta btn-lg btn-block" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar pedido de orçamento"}
            {!enviando && <Icon name="arrow-right" />}
          </button>

          {erroEnvio && (
            <div className="warn on" role="alert" style={{ marginTop: 10 }}>
              {erroEnvio}{" "}
              <a
                href={WA}
                target="_blank"
                rel="noopener"
                style={{ fontWeight: 700, textDecoration: "underline" }}
              >
                Falar no WhatsApp
              </a>
            </div>
          )}

          <div className="secure">
            <Icon name="lock" />
            Seus dados vão só para o time comercial da BB Brindes.
          </div>
        </form>
      </div>
    </div>
  );
}

// Campo do formulario (.fld do mockup): label + input, marcando .err quando
// invalido. O [required] fica no input para o A11y, mas a validacao real roda no
// submit (noValidate), igual ao mockup.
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
  erro?: boolean;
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
        aria-invalid={erro || undefined}
        onChange={(e) => onChange(mask ? mask(e.target.value) : e.target.value)}
      />
    </div>
  );
}
