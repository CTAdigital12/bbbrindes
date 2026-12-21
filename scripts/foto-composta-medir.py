"""Mede a geometria da FOTO COMPOSTA da PDP e gera a tabela usada pelo front.

A PDP dos squeezes/cantis Green Fibras (109G/GC, 110G/GC, 113G/GC, 114G/GC,
125G/GC) mostra a garrafa na cor escolhida compondo DUAS fotos reais em camadas:
  - corpo  = foto do produto IRMAO comum (109, 110, 113, 114, 125) naquela cor;
  - tampa  = foto do proprio produto na cor de tampa escolhida.
As fotos do banco nao tem o mesmo recorte (tamanhos, margens e ate tampas de
alturas diferentes), entao o encaixe nao sai de uma regra fixa: este script MEDE
cada foto e grava o resultado em frontend/src/data/foto-composta-medidas.ts.

O que ele mede, por produto:
  1. contorno da base da tampa: a regiao em que as fotos de tampa DIFEREM entre
     si e a tampa (o corpo e o mesmo em todas). A borda de baixo dessa regiao,
     coluna a coluna, vira um poligono de 13 pontos (a base da tampa e curva);
  2. encaixe de cada foto de corpo do irmao no quadro da foto de tampa: escala
     pela largura maxima do corpo, ancora no fundo e no centro (retangulo em %
     do quadro da foto de tampa);
  3. desvio das bordas depois do encaixe (so para conferencia, nao vai pro front).

A tabela guarda o NOME DO ARQUIVO de cada foto medida. O front so compoe quando a
foto cadastrada ainda e aquele arquivo: trocou a foto no admin, a composicao
daquela cor desliga sozinha (volta a foto normal) ate este script rodar de novo.

Requisito: Python 3 + Pillow (pip install pillow).

Uso (na raiz do repo):
  python scripts/foto-composta-medir.py --backend https://<backend> \
      --cache <pasta_de_imagens> [--conferencia <pasta_de_saida>]
  python scripts/foto-composta-medir.py --snapshot produtos.json --cache <pasta>

  --backend      le GET /api/produtos?limit=1000&depth=1 (API publica do Payload)
  --snapshot     em vez do backend, um JSON ja baixado no formato {docs:[...]}
  --cache        pasta onde as fotos sao baixadas (reaproveita o que ja existe)
  --conferencia  grava uma folha de contato por produto (todas as cores de corpo)
  --saida        caminho do .ts (padrao frontend/src/data/foto-composta-medidas.ts)
  --pylib        pasta extra no sys.path (quando o Pillow nao esta instalado global)
"""
import argparse
import json
import os
import re
import sys
import urllib.request

ap = argparse.ArgumentParser()
ap.add_argument("--backend")
ap.add_argument("--snapshot")
ap.add_argument("--cache", required=True)
ap.add_argument("--conferencia")
ap.add_argument("--saida", default="frontend/src/data/foto-composta-medidas.ts")
ap.add_argument("--pylib")
args = ap.parse_args()
if args.pylib:
    sys.path.insert(0, args.pylib)

from PIL import Image, ImageChops, ImageDraw  # noqa: E402

# Familias: irmao comum -> produtos compostos (mesma garrafa, tampa Green Fibras).
FAMILIAS = {"109": ["109G", "109GC"], "110": ["110G", "110GC"], "113": ["113G", "113GC"],
            "114": ["114G", "114GC"], "125": ["125G", "125GC"]}
NPTS = 13      # pontos do contorno da base da tampa
FOLGA = 0.005  # sobe o corte 0,5% da altura (3 px em 591): some o filete claro
LIMIAR = 40    # diferenca minima (0..255) para um pixel contar como "tampa"


def carregar_docs():
    if args.snapshot:
        return json.load(open(args.snapshot, encoding="utf-8"))["docs"]
    if not args.backend:
        sys.exit("informe --backend ou --snapshot")
    url = args.backend.rstrip("/") + "/api/produtos?limit=1000&depth=1"
    req = urllib.request.Request(url, headers={"User-Agent": "foto-composta-medir"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)["docs"]


def url_de(im):
    return im.get("url") if isinstance(im, dict) else None


def baixar(u, sub):
    pasta = os.path.join(args.cache, sub)
    os.makedirs(pasta, exist_ok=True)
    destino = os.path.join(pasta, u.split("/")[-1])
    if not os.path.exists(destino):
        req = urllib.request.Request(u, headers={"User-Agent": "foto-composta-medir"})
        with urllib.request.urlopen(req, timeout=120) as r, open(destino, "wb") as f:
            f.write(r.read())
    return destino


def abrir(caminho):
    return Image.open(caminho).convert("RGBA")


def mascara(im):
    return im.split()[3].point(lambda v: 255 if v > 128 else 0)


def linhas(mask):
    """Por linha: (x0, x1) do objeto; None quando a linha tem menos de 3 px."""
    larg, alt = mask.size
    px = mask.load()
    out = []
    for y in range(alt):
        xs = [x for x in range(larg) if px[x, y]]
        out.append((xs[0], xs[-1]) if len(xs) >= 3 else None)
    return out


def caixa_corpo(mask, y_ini):
    ls = linhas(mask)
    x0 = min(l[0] for l in ls[y_ini:] if l)
    x1 = max(l[1] for l in ls[y_ini:] if l)
    y_fundo = max(y for y, l in enumerate(ls) if l)
    return x0, x1, y_fundo, ls


def suavizar(vals, janela=4):
    n = len(vals)
    a = [max(vals[max(0, i - janela): i + janela + 1]) for i in range(n)]
    b = []
    for i in range(n):
        j = sorted(a[max(0, i - janela): i + janela + 1])
        b.append(j[len(j) // 2])
    return b


def em_fundo_neutro(im):
    bg = Image.new("RGB", im.size, (128, 128, 128))
    bg.paste(im, mask=im.split()[3])
    return bg


def medir_produto(cod, irmao, tampas, corpos):
    """tampas/corpos: {codigo_cor: caminho_do_arquivo}."""
    ks = sorted(tampas)
    imgs_t = {k: abrir(tampas[k]) for k in ks}
    ref = imgs_t[ks[0]]
    larg, alt = ref.size
    imgs_c = {k: Image.open(corpos[k]) for k in sorted(corpos)}

    # 1) regiao da tampa = onde as fotos de tampa diferem. Nos produtos com so 2
    # fotos de tampa (G) soma a diferenca contra a foto Natural (08) do irmao,
    # quando ela tem o mesmo quadro (e a mesma foto com a tampa trocada).
    fontes = [im for im in imgs_t.values() if im.size == (larg, alt)]
    if len(ks) <= 2 and "08" in imgs_c and imgs_c["08"].size == (larg, alt):
        fontes.append(imgs_c["08"].convert("RGBA"))
    acc = Image.new("L", (larg, alt), 0)
    for i in range(len(fontes)):
        for j in range(i + 1, len(fontes)):
            d = ImageChops.difference(em_fundo_neutro(fontes[i]), em_fundo_neutro(fontes[j]))
            acc = ImageChops.lighter(acc, d.convert("L"))
    m = acc.point(lambda v: 255 if v > LIMIAR else 0)
    px = m.load()
    dens = [sum(1 for x in range(larg) if px[x, y]) for y in range(alt)]
    y_pico = max(range(alt // 2), key=lambda y: dens[y])
    y_fim, vazias = y_pico, 0
    for y in range(y_pico, alt):  # desce enquanto a diferenca for continua
        if dens[y] >= 3:
            y_fim, vazias = y, 0
        else:
            vazias += 1
            if vazias > 2:
                break
    colunas = []
    for x in range(larg):
        ys = [y for y in range(0, y_fim + 1) if px[x, y]]
        colunas.append((len(ys), ys[-1] if ys else 0))
    validas = [x for x, (n, _) in enumerate(colunas) if n >= 5]
    x0, x1 = validas[0], validas[-1]
    liso = suavizar([colunas[x][1] for x in range(x0, x1 + 1)])
    pts = []
    for i in range(NPTS):
        x = x0 + round(i * (x1 - x0) / (NPTS - 1))
        pts.append((x, liso[x - x0]))
    y_max = max(p[1] for p in pts)

    # 2) encaixe de cada foto de corpo no quadro da foto de tampa.
    mt = mascara(ref)
    y_ini_t = y_max + round(0.06 * alt)
    tx0, tx1, ty_fundo, lin_t = caixa_corpo(mt, y_ini_t)
    larg_t = tx1 - tx0 + 1
    centro_t = (tx0 + tx1 + 1) / 2
    corpos_out, fora = {}, {}
    for k, bruto in imgs_c.items():
        im = bruto.convert("RGBA")
        if bruto.mode != "RGBA" or im.split()[3].getextrema()[0] > 200:
            fora[k] = "foto sem fundo transparente"
            continue
        lb, ab = im.size
        mb = mascara(im)
        bb = mb.getbbox()
        y_ini_b = bb[1] + round((y_ini_t / alt) * (bb[3] - bb[1]))
        bx0, bx1, by_fundo, lin_b = caixa_corpo(mb, y_ini_b)
        s = larg_t / (bx1 - bx0 + 1)
        esq = centro_t - s * (bx0 + bx1 + 1) / 2
        topo = (ty_fundo + 1) - s * (by_fundo + 1)
        desvios = []
        for y in range(y_max + 4, alt):
            a = lin_t[y]
            yb = (y + 0.5 - topo) / s
            if not a or yb < 0 or yb >= ab or not lin_b[int(yb)]:
                continue
            b = lin_b[int(yb)]
            desvios.append(abs((esq + s * b[0]) - a[0]))
            desvios.append(abs((esq + s * (b[1] + 1)) - (a[1] + 1)))
        desvios.sort()
        corpos_out[k] = {
            "arquivo": os.path.basename(corpos[k]),
            # "+ 0.0" tira o zero negativo (-0.0) do arredondamento
            "ret": [round(100 * esq / larg, 2) + 0.0, round(100 * topo / alt, 2) + 0.0,
                    round(100 * s * lb / larg, 2), round(100 * s * ab / alt, 2)],
            "_desvio_medio": round(sum(desvios) / len(desvios), 2) if desvios else None,
            "_desvio_p95": round(desvios[int(len(desvios) * 0.95)], 2) if desvios else None,
        }
    return {
        "irmao": irmao,
        "proporcao": [larg, alt],
        "contorno": [[round(100 * (x + 0.5) / larg, 2), round(100 * ((y + 1) / alt - FOLGA), 2)]
                     for x, y in pts],
        "tampas": {k: os.path.basename(tampas[k]) for k in ks},
        "corpos": corpos_out,
        "_fora": fora,
    }


def folha_conferencia(cod, med, pasta_t, pasta_c, destino):
    """Compoe todas as cores de corpo (tampas em rodizio), como o CSS faz."""
    larg, alt = med["proporcao"]
    z, pad, sobre = 2, 16, 0.35
    kts = sorted(med["tampas"])
    cels = []
    for i, (k, c) in enumerate(sorted(med["corpos"].items())):
        t = abrir(os.path.join(pasta_t, med["tampas"][kts[i % len(kts)]]))
        b = abrir(os.path.join(pasta_c, c["arquivo"]))
        cw, ch = larg * z + 2 * pad, alt * z + 2 * pad
        out = Image.new("RGBA", (cw, ch), (232, 238, 222, 255))
        e, tp, w, h = c["ret"]
        br = b.resize((round(w / 100 * larg * z), round(h / 100 * alt * z)), Image.LANCZOS)
        cam = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cam.paste(br, (pad + round(e / 100 * larg * z), pad + round(tp / 100 * alt * z)), br)
        pts = [(pad + x / 100 * larg * z, pad + y / 100 * alt * z) for x, y in med["contorno"]]
        s = sobre / 100 * alt * z
        mk = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(mk).polygon(
            [(-9, pts[0][1] - s)] + [(x, y - s) for x, y in pts]
            + [(cw + 9, pts[-1][1] - s), (cw + 9, ch + 9), (-9, ch + 9)], fill=255)
        out.paste(cam, (0, 0), ImageChops.multiply(cam.split()[3], mk))
        tr = t.resize((larg * z, alt * z), Image.LANCZOS)
        cam2 = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cam2.paste(tr, (pad, pad), tr)
        mk2 = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(mk2).polygon(
            [(-9, -9), (cw + 9, -9), (cw + 9, pts[-1][1])] + list(reversed(pts)) + [(-9, pts[0][1])],
            fill=255)
        out.paste(cam2, (0, 0), ImageChops.multiply(cam2.split()[3], mk2))
        cels.append(out.convert("RGB"))
    if not cels:
        return
    cw, ch = cels[0].size
    cols = 9
    folha = Image.new("RGB", (cols * (cw + 6), ((len(cels) + cols - 1) // cols) * (ch + 6)), "white")
    for i, im in enumerate(cels):
        folha.paste(im, ((i % cols) * (cw + 6), (i // cols) * (ch + 6)))
    folha.save(destino)


docs = carregar_docs()
por_codigo = {p.get("codigoSite"): p for p in docs}
tabela = {}
for irmao, compostos in FAMILIAS.items():
    doc_irmao = por_codigo.get(irmao)
    if not doc_irmao:
        print(f"!! irmao {irmao} nao encontrado, familia pulada")
        continue
    corpos = {c["codigo"]: baixar(url_de(c["imagem"]), irmao)
              for c in doc_irmao.get("cores") or [] if c.get("codigo") and url_de(c.get("imagem"))}
    for cod in compostos:
        doc = por_codigo.get(cod)
        if not doc:
            print(f"!! produto {cod} nao encontrado")
            continue
        tampas = {c["codigo"]: baixar(url_de(c["imagem"]), cod)
                  for c in (doc.get("variacao") or {}).get("coresAcessorio") or []
                  if c.get("codigo") and url_de(c.get("imagem"))}
        if len(tampas) < 2:
            print(f"!! {cod}: precisa de pelo menos 2 fotos de tampa para achar a regiao da tampa")
            continue
        med = medir_produto(cod, irmao, tampas, corpos)
        tabela[cod] = med
        p95 = sorted(((v["_desvio_p95"] or 0, k) for k, v in med["corpos"].items()), reverse=True)[:3]
        print(f"{cod}: quadro {med['proporcao']} | tampas {len(med['tampas'])} | corpos "
              f"{len(med['corpos'])} | fora {med['_fora']} | corte y {med['contorno'][0][1]}%.."
              f"{max(p[1] for p in med['contorno'])}% | maiores desvios p95 (px, cor) {p95}")
        if args.conferencia:
            os.makedirs(args.conferencia, exist_ok=True)
            folha_conferencia(cod, med, os.path.join(args.cache, cod), os.path.join(args.cache, irmao),
                              os.path.join(args.conferencia, f"conferencia-{cod}.png"))


def limpar(o):
    if isinstance(o, dict):
        return {k: limpar(v) for k, v in o.items() if not k.startswith("_")}
    return o


corpo_ts = json.dumps(limpar(tabela), ensure_ascii=False, indent=2)
# listas de numeros numa linha so (o diff da tabela fica legivel)
corpo_ts = re.sub(r"\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]",
                  lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", corpo_ts)
cabecalho = """// GERADO por scripts/foto-composta-medir.py. NAO editar a mao: rode o script de
// novo quando uma foto de tampa (produtos G/GC) ou de corpo (irmaos 109, 110, 113,
// 114, 125) for trocada no admin. So o servidor (build) importa este arquivo; a PDP
// recebe apenas o recorte do produto da pagina (ver lib/foto-composta.ts).
import type { MedidaFotoComposta } from "@/lib/foto-composta";

export const FOTO_COMPOSTA_MEDIDAS: Record<string, MedidaFotoComposta> = """
with open(args.saida, "w", encoding="utf-8", newline="\n") as f:
    f.write(cabecalho + corpo_ts + ";\n")
print("gravado:", args.saida, "| produtos:", len(tabela),
      "| combinacoes:", sum(len(m["tampas"]) * len(m["corpos"]) for m in tabela.values()))
