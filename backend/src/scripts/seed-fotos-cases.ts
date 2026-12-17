// Seed das 8 fotos dos cases aprovados (frente cases). Sobe as webp de
// frontend/public/img/cases pra Media (idempotente por filename) e amarra em
// cases.imagem casando por slug. Atualiza SO o campo imagem (preserva o resto do
// doc). Pula o case que ja tem imagem no painel, pra nao atropelar edicao do
// cliente (re-rodar e seguro). Mesma relacao slug->arquivo do front
// (frontend/src/data/cases.ts, CASE_FOTOS).
//
// Rodar na pasta backend/ (via railway run, pra usar o R2 de prod):
//   railway run npx payload run src/scripts/seed-fotos-cases.ts

import path from 'path'
import { fileURLToPath } from 'url'

import { getPayload } from 'payload'
import config from '@payload-config'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const CASES = path.resolve(dirname, '../../../frontend/public/img/cases')

// slug do case -> arquivo webp + alt (cliente: titulo). 8 das 19 (as aprovadas
// com foto). Mesma relacao do CASE_FOTOS do front.
const FOTOS: { slug: string; arquivo: string; alt: string }[] = [
  { slug: 'talheres-personalizados-para-campanha-de-natal', arquivo: 'case-01-coca-cola-utensilios.webp', alt: 'Coca-Cola: Talheres personalizados para campanha de Natal' },
  { slug: 'mini-bowl-colecionavel-para-volta-as-aulas', arquivo: 'case-02-del-valle-lancheira.webp', alt: 'Del Valle: Mini bowl colecionável para Volta às Aulas' },
  { slug: 'estojo-personalizado', arquivo: 'case-03-porta-aparelho-ortodontico.webp', alt: 'Neodent: Estojo personalizado' },
  { slug: 'forma-de-gelo-personalizada', arquivo: 'case-04-forma-de-gelo.webp', alt: 'Sprite: Forma de gelo personalizada' },
  { slug: 'porta-capsulas-para-o-e-commerce-oficial', arquivo: 'case-05-dolce-gusto-porta-capsulas.webp', alt: 'Nescafé Dolce Gusto: Porta-cápsulas para o e-commerce oficial' },
  { slug: 'replica-da-taca-personalizada', arquivo: 'case-06-stella-artois-taca.webp', alt: 'Stella Artois: Réplica da taça personalizada' },
  { slug: 'bowl-coracao-personalizado', arquivo: 'case-07-bowls-coracao.webp', alt: 'Nestlé: Bowl Coração personalizado' },
  { slug: 'chaveiro-polvo-green-plasticaria', arquivo: 'case-08-chaveiro-polvo.webp', alt: 'PRIO: Chaveiro Polvo Green Plasticaria' },
]

const payload = await getPayload({ config })

async function mediaId(arquivo: string, alt: string): Promise<number> {
  const existe = await payload.find({
    collection: 'media',
    where: { filename: { equals: arquivo } },
    limit: 1,
  })
  if (existe.totalDocs > 0) return existe.docs[0].id as number
  const doc = await payload.create({
    collection: 'media',
    data: { alt },
    filePath: path.join(CASES, arquivo),
  })
  return doc.id as number
}

let ligados = 0
let jaTinha = 0
let semCase = 0
for (const f of FOTOS) {
  const existe = await payload.find({
    collection: 'cases',
    where: { slug: { equals: f.slug } },
    limit: 1,
    depth: 0,
  })
  if (existe.totalDocs === 0) {
    payload.logger.warn(`[seed-fotos-cases] case nao encontrado por slug: ${f.slug}`)
    semCase++
    continue
  }
  const doc = existe.docs[0] as Record<string, any>
  if (doc.imagem) {
    payload.logger.info(`[seed-fotos-cases] ${f.slug} ja tem imagem no painel; pulando`)
    jaTinha++
    continue
  }
  const media = await mediaId(f.arquivo, f.alt)
  await payload.update({ collection: 'cases', id: doc.id as number, data: { imagem: media } })
  payload.logger.info(`[seed-fotos-cases] ${f.slug} -> media ${media} (${f.arquivo})`)
  ligados++
}

payload.logger.info(`[seed-fotos-cases] ${ligados} ligados, ${jaTinha} ja tinham, ${semCase} sem case`)
process.exit(0)
