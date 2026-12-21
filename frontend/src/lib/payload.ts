// Acesso a REST API do Payload para o front (S03-04). O site e export estatico:
// estes fetches rodam no BUILD (SSG). Sem revalidacao ao vivo por enquanto (o
// modo ISR fica para o S03-08, junto da migracao de hosting). Toda leitura tem
// timeout curto e quem chama trata a falha caindo no mock, para o build nao
// travar nem quebrar quando o backend nao estiver acessivel (ex.: CI do Pages).

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001";

type FindParams = {
  limit?: number;
  sort?: string;
  depth?: number;
  // Filtros crus do Payload, ex.: { "where[slug][equals]": "cantil-500ml" }.
  where?: Record<string, string>;
  // Campos a devolver (select do Payload). Subcampo de grupo vai com ponto, ex.:
  // ["quantidadeMinima", "canais.site"] vira select[quantidadeMinima]=true e
  // select[canais][site]=true, a forma documentada pelo Payload para a REST API
  // (https://payloadcms.com/docs/queries/select). Sem isso a API devolve o
  // documento inteiro.
  select?: string[];
  timeoutMs?: number;
};

// Lista documentos de uma colecao publica. Lanca em erro de rede, timeout ou
// status != 2xx; retorna o array `docs` (pode vir vazio). Quem chama decide o
// fallback.
export async function payloadFind<T = Record<string, unknown>>(
  collection: string,
  { limit = 100, sort, depth = 0, where, select, timeoutMs = 8000 }: FindParams = {},
): Promise<T[]> {
  const qs = new URLSearchParams({ limit: String(limit), depth: String(depth) });
  if (sort) qs.set("sort", sort);
  for (const [chave, valor] of Object.entries(where ?? {})) qs.set(chave, valor);
  for (const campo of select ?? []) qs.set(`select[${campo.split(".").join("][")}]`, "true");

  // Timeout para o build nao pendurar se o backend estiver lento/fora do ar.
  // 8s tolera o cold start do homolog (Railway/Supabase free) sem cair no mock a
  // toa; com o backend quente a leitura volta em menos de 1s. O 4s de antes
  // derrubava o build no mock quando o container acordava frio.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BACKEND}/api/${collection}?${qs.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Payload ${collection} respondeu ${res.status}`);
    const data = (await res.json()) as { docs?: T[] };
    return data.docs ?? [];
  } finally {
    clearTimeout(timeout);
  }
}

// Le um Global do Payload (singleton), ex.: as configuracoes do site. Diferente
// de payloadFind: o endpoint GET /api/globals/:slug devolve o doc DIRETO (sem o
// envelope { docs }). Mesma estrategia de timeout/abort; quem chama trata a falha
// caindo no mock.
export async function payloadGlobal<T = Record<string, unknown>>(
  slug: string,
  { depth = 0, timeoutMs = 8000 }: { depth?: number; timeoutMs?: number } = {},
): Promise<T> {
  const qs = new URLSearchParams({ depth: String(depth) });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BACKEND}/api/globals/${slug}?${qs.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Payload global ${slug} respondeu ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

// Normaliza data do Payload (ISO com hora, ex.: 2026-04-12T00:00:00.000Z) para
// o formato date-only (2026-04-12) que a UI do wireframe ja espera.
export function toDateOnly(value: unknown): string {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

// Extrai texto puro de um campo richText (lexical) do Payload. O wireframe
// renderiza o conteudo do post como texto simples; a formatacao rica fica para
// quando a PDP/blog ganharem render de richText de verdade.
type LexicalNode = {
  text?: string;
  type?: string;
  children?: LexicalNode[];
};

export function lexicalToPlainText(rich: unknown): string {
  const root = (rich as { root?: LexicalNode } | null)?.root;
  if (!root?.children) return "";

  const paragrafos: string[] = [];
  for (const bloco of root.children) {
    paragrafos.push(coletarTexto(bloco).trim());
  }
  return paragrafos.filter(Boolean).join("\n\n");
}

function coletarTexto(node: LexicalNode): string {
  if (typeof node.text === "string") return node.text;
  if (!node.children) return "";
  return node.children.map(coletarTexto).join("");
}
