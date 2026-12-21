import { describe, it, expect } from "vitest";
import type { Produto } from "@/lib/types";
import { FOTO_COMPOSTA_MEDIDAS } from "@/data/foto-composta-medidas";
import {
  FOTO_COMPOSTA_ATIVA,
  arquivoDaUrl,
  fotoCompostaDaPagina,
  resolverFotoComposta,
  type MedidaFotoComposta,
} from "./foto-composta";

const CDN = "https://backend.exemplo/api/media/file/";

function produto(parcial: Partial<Produto> & { codigoSite: string }): Produto {
  return {
    slug: parcial.codigoSite.toLowerCase(),
    nome: `Produto ${parcial.codigoSite}`,
    categoria: "squeezes",
    descricao: "",
    material: "",
    aplicacoes: [],
    cores: [],
    personalizavel: true,
    faixaPreco: "4-a-15",
    destaques: [],
    ...parcial,
  };
}

const MEDIDAS: Record<string, MedidaFotoComposta> = {
  "900GC": {
    irmao: "900",
    proporcao: [200, 600],
    contorno: [
      [20, 20],
      [50, 21],
      [80, 20],
    ],
    tampas: { "52": "tampa-palha.webp", "53": "tampa-lilas.webp" },
    corpos: {
      "02": { arquivo: "corpo-preto.webp", ret: [0, -1, 100, 101] },
      "03": { arquivo: "corpo-branco.webp", ret: [-2, 0, 104, 100] },
      "04": { arquivo: "corpo-amarelo.webp", ret: [0, 0, 100, 100] },
    },
  },
};

const irmao = produto({
  codigoSite: "900",
  cores: [
    { nome: "Preto", codigo: "02", hex: "#1f1f1f", imagem: CDN + "corpo-preto.webp" },
    { nome: "Branco", codigo: "03", hex: "#f4f4f1", imagem: CDN + "corpo-branco.webp?v=2" },
    // Foto TROCADA no admin depois da medida (outro arquivo).
    { nome: "Amarelo", codigo: "04", hex: "#f6c832", imagem: CDN + "corpo-amarelo-novo.webp" },
  ],
});

const composto = produto({
  codigoSite: "900GC",
  cores: [
    { nome: "Preto", codigo: "02", hex: "#cbd5e1" },
    { nome: "Branco", codigo: "03", hex: "#cbd5e1" },
    { nome: "Amarelo", codigo: "04", hex: "#cbd5e1" },
    { nome: "Verde", codigo: "12", hex: "#cbd5e1" }, // sem medida
  ],
  variacao: {
    base: { rotulo: "Garrafa", naoPreencher: false, cores: [] },
    acessorio: {
      rotulo: "Tampa",
      naoPreencher: false,
      cores: [
        { nome: "GF Palha", codigo: "52", hex: "#d9c28b", imagem: CDN + "tampa-palha.webp" },
        // Foto de tampa trocada: sai da composicao.
        { nome: "GF Lilás", codigo: "53", hex: "#a98fb0", imagem: CDN + "tampa-lilas-nova.webp" },
      ],
    },
    combinacoes: [],
  },
});

describe("arquivoDaUrl", () => {
  it("devolve o ultimo trecho do caminho, sem query, decodificado", () => {
    expect(arquivoDaUrl(CDN + "foto-a.webp")).toBe("foto-a.webp");
    expect(arquivoDaUrl(CDN + "foto%20a.webp?x=1#y")).toBe("foto a.webp");
    expect(arquivoDaUrl(undefined)).toBe("");
  });
});

describe("resolverFotoComposta", () => {
  it("monta a composicao so com as fotos que ainda sao o arquivo medido", () => {
    const fc = resolverFotoComposta(composto, [irmao, composto], MEDIDAS);
    expect(fc).toBeDefined();
    expect(fc?.proporcao).toEqual([200, 600]);
    expect(fc?.contorno).toHaveLength(3);
    // Tampa: so a Palha bate com o arquivo medido.
    expect(fc?.tampas).toEqual([CDN + "tampa-palha.webp"]);
    // Corpo por NOME da cor do produto: Preto e Branco entram (a query da URL nao
    // atrapalha); Amarelo saiu (foto trocada) e Verde nunca foi medido.
    expect(Object.keys(fc?.corpos ?? {}).sort()).toEqual(["Branco", "Preto"]);
    expect(fc?.corpos.Preto).toEqual({ src: CDN + "corpo-preto.webp", ret: [0, -1, 100, 101] });
    expect(fc?.corpos.Branco.ret).toEqual([-2, 0, 104, 100]);
  });

  it("produto fora da tabela nao tem foto composta", () => {
    expect(resolverFotoComposta(irmao, [irmao, composto], MEDIDAS)).toBeUndefined();
    expect(
      resolverFotoComposta(produto({ codigoSite: "143" }), [irmao], MEDIDAS),
    ).toBeUndefined();
    const semCodigo = { ...composto, codigoSite: undefined };
    expect(resolverFotoComposta(semCodigo, [irmao], MEDIDAS)).toBeUndefined();
  });

  it("sem o irmao no catalogo (ou com o catalogo do mock) nao compoe", () => {
    expect(resolverFotoComposta(composto, [composto], MEDIDAS)).toBeUndefined();
    expect(resolverFotoComposta(composto, [], MEDIDAS)).toBeUndefined();
  });

  it("sem nenhuma foto de tampa ou de corpo valida nao compoe", () => {
    const semTampa: Produto = {
      ...composto,
      variacao: {
        ...composto.variacao!,
        acessorio: { ...composto.variacao!.acessorio, cores: [] },
      },
    };
    expect(resolverFotoComposta(semTampa, [irmao], MEDIDAS)).toBeUndefined();
    const irmaoSemFoto = { ...irmao, cores: irmao.cores.map((c) => ({ ...c, imagem: undefined })) };
    expect(resolverFotoComposta(composto, [irmaoSemFoto], MEDIDAS)).toBeUndefined();
  });
});

describe("fotoCompostaDaPagina (chave FOTO_COMPOSTA_ATIVA)", () => {
  it("a chave esta desligada: aguardando o cliente aprovar mostrar montagem", () => {
    // Trava de seguranca: religar e trocar a constante E este teste, de proposito.
    expect(FOTO_COMPOSTA_ATIVA).toBe(false);
  });

  it("no padrao (chave desligada) a pagina nao passa a composta, nem pro produto medido", () => {
    // O mesmo cenario em que o resolver monta a composicao.
    expect(resolverFotoComposta(composto, [irmao, composto], MEDIDAS)).toBeDefined();
    expect(fotoCompostaDaPagina(composto, [irmao, composto], MEDIDAS)).toBeUndefined();
  });

  it("desligada explicitamente nao passa a composta", () => {
    expect(fotoCompostaDaPagina(composto, [irmao, composto], MEDIDAS, false)).toBeUndefined();
  });

  it("ligada devolve exatamente o que o resolver monta (religar nao perde nada)", () => {
    expect(fotoCompostaDaPagina(composto, [irmao, composto], MEDIDAS, true)).toEqual(
      resolverFotoComposta(composto, [irmao, composto], MEDIDAS),
    );
    expect(fotoCompostaDaPagina(irmao, [irmao, composto], MEDIDAS, true)).toBeUndefined();
  });
});

// Tabela gerada por scripts/foto-composta-medir.py: confere a forma e o escopo.
describe("FOTO_COMPOSTA_MEDIDAS (tabela gerada)", () => {
  const ESPERADO: Record<string, string> = {
    "109G": "109",
    "109GC": "109",
    "110G": "110",
    "110GC": "110",
    "113G": "113",
    "113GC": "113",
    "114G": "114",
    "114GC": "114",
    "125G": "125",
    "125GC": "125",
  };

  it("cobre exatamente os 10 squeezes/cantis Green Fibras, cada um com o seu irmao", () => {
    expect(Object.keys(FOTO_COMPOSTA_MEDIDAS).sort()).toEqual(Object.keys(ESPERADO).sort());
    for (const [cod, irmaoEsperado] of Object.entries(ESPERADO)) {
      expect(FOTO_COMPOSTA_MEDIDAS[cod].irmao).toBe(irmaoEsperado);
    }
  });

  it("toda medida tem quadro, contorno crescente dentro do quadro, tampas e corpos", () => {
    for (const [cod, m] of Object.entries(FOTO_COMPOSTA_MEDIDAS)) {
      expect(m.proporcao, cod).toHaveLength(2);
      // Quadro em pe (garrafa): a composicao assume foto mais alta que larga.
      expect(m.proporcao[0], cod).toBeLessThan(m.proporcao[1]);
      expect(m.contorno.length, cod).toBeGreaterThanOrEqual(2);
      m.contorno.forEach((p, i) => {
        expect(p, cod).toHaveLength(2);
        expect(p[0], cod).toBeGreaterThanOrEqual(0);
        expect(p[0], cod).toBeLessThanOrEqual(100);
        // A tampa fica no terco de cima da foto.
        expect(p[1], cod).toBeGreaterThan(5);
        expect(p[1], cod).toBeLessThan(40);
        if (i > 0) expect(p[0], cod).toBeGreaterThan(m.contorno[i - 1][0]);
      });
      // G = 2 cores de tampa (50, 51); GC = 6 (52..57).
      expect(Object.keys(m.tampas).length, cod).toBe(cod.endsWith("GC") ? 6 : 2);
      expect(Object.keys(m.corpos).length, cod).toBeGreaterThanOrEqual(16);
      for (const [cor, c] of Object.entries(m.corpos)) {
        expect(c.arquivo, `${cod}/${cor}`).toMatch(/\.webp$/);
        expect(c.ret, `${cod}/${cor}`).toHaveLength(4);
        // Encaixe plausivel: a foto de corpo ocupa mais ou menos o quadro da tampa.
        expect(c.ret[2], `${cod}/${cor}`).toBeGreaterThan(90);
        expect(c.ret[2], `${cod}/${cor}`).toBeLessThan(120);
        expect(c.ret[3], `${cod}/${cor}`).toBeGreaterThan(90);
        expect(c.ret[3], `${cod}/${cor}`).toBeLessThan(120);
      }
    }
  });

  it("672 combinacoes garrafa x tampa: so o Amarelo (04) do 125G/125GC fica de fora", () => {
    let total = 0;
    for (const [cod, m] of Object.entries(FOTO_COMPOSTA_MEDIDAS)) {
      total += Object.keys(m.tampas).length * Object.keys(m.corpos).length;
      const temAmarelo = "04" in m.corpos;
      expect(temAmarelo, cod).toBe(!cod.startsWith("125"));
    }
    expect(total).toBe(672);
  });
});
