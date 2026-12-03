"use client"
/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from 'react'
import { requestJSON, uploadImage } from '../friendly/api'
import { semDescricao } from './midia-data'
import { MidiaAltEditor } from './MidiaAltEditor'
import type { Media } from '../friendly/model'
type MediaExtra = Media & { filesize?: number | null; width?: number | null; height?: number | null; mimeType?: string }
const PER_PAGE = 36
// Biblioteca de imagens: grade com busca, paginacao e envio. A edicao amigavel e a
// descricao (alt) de cada imagem, pelo modal. Busca as imagens pela API (como o
// MediaPicker), sem carregar tudo de uma vez.
export function MidiaList({ canUpdate = true, canDelete = true }: { canUpdate?: boolean; canDelete?: boolean }) {
  const [images, setImages] = useState<MediaExtra[]>([])
  const [search, setSearch] = useState('')
  const [soSemAlt, setSoSemAlt] = useState(false)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<number>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<MediaExtra>()
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    // Busca pelo NOME NORMAL do produto. O slug do produto e o filename das media ja sao
    // "slugificados" (minusculo, sem acento, espaco vira hifen), entao normalizamos o termo
    // digitado do mesmo jeito (NFD + tira acento, minusculo, trim) e quebramos em palavras,
    // para casar sem depender de acento, maiuscula ou ordem das palavras.
    const termos = search.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().split(/\s+/).filter(Boolean)
    void (async () => {
      try {
        // Busca produto-aware: alem de casar o nome no filename, acha o PRODUTO pelo slug
        // (sem acento e completo) e traz as fotos dele, da galeria (`imagens`) e a foto por
        // cor (`cores[].imagem`). Assim o nome OFICIAL completo do produto, que costuma ser
        // mais longo que o filename, tambem acha as fotos. Juntamos tudo numa unica query de
        // media no fim, para a paginacao continuar nativa.
        const idsFotos = new Set<number>()
        if (termos.length) {
          const pq = new URLSearchParams({ limit: '50', depth: '0' })
          termos.forEach((termo, i) => pq.set(`where[and][${i}][slug][contains]`, termo))
          const prod = await requestJSON<{ docs: Array<{ imagens?: unknown[]; cores?: Array<{ imagem?: unknown }> }> }>(`/api/produtos?${pq}`, { signal: controller.signal })
          const addId = (valor: unknown) => { const id = valor && typeof valor === 'object' ? (valor as { id?: number }).id : valor; if (typeof id === 'number') idsFotos.add(id) }
          for (const p of prod.docs) { if (Array.isArray(p.imagens)) p.imagens.forEach(addId); if (Array.isArray(p.cores)) p.cores.forEach(c => addId(c?.imagem)) }
        }
        const query = new URLSearchParams({ limit: String(PER_PAGE), page: String(page), depth: '0', sort: '-createdAt' })
        query.set('where[and][0][mimeType][contains]', 'image')
        if (termos.length) {
          // OR: casa o nome no filename (cada palavra num AND) OU e uma foto de produto achado
          // pelo slug. O grupo id-in so entra quando ha ids, para nao mandar um "id in" vazio.
          termos.forEach((termo, i) => query.set(`where[and][1][or][0][and][${i}][filename][contains]`, termo))
          if (idsFotos.size) query.set('where[and][1][or][1][id][in]', [...idsFotos].join(','))
        }
        const result = await requestJSON<{ docs: MediaExtra[]; totalPages: number; totalDocs: number }>(`/api/media?${query}`, { signal: controller.signal })
        setImages(result.docs); setPages(result.totalPages); setTotal(result.totalDocs)
      } catch (cause) {
        if ((cause as Error).name !== 'AbortError') setError((cause as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [search, page])
  async function upload(files: FileList | null) {
    if (!files?.length) return
    setLoading(true); setError(''); setMessage('')
    try {
      const uploaded: MediaExtra[] = []
      for (const file of Array.from(files)) uploaded.push(await uploadImage(file) as MediaExtra)
      setImages(previous => [...uploaded, ...previous])
      setTotal(t => t + uploaded.length)
      setMessage(`${uploaded.length} imagem(ns) enviada(s). Lembre de escrever a descricao de cada uma.`)
    } catch (cause) { setError((cause as Error).message) } finally { setLoading(false) }
  }
  function onSaved(doc: Media, note = 'Descricao salva.') {
    setImages(previous => previous.map(m => m.id === doc.id ? { ...m, ...doc } : m))
    setEditing(undefined); setMessage(note)
  }
  // Exclui o documento de midia inteiro. A grade carrega as imagens por fetch
  // proprio (useEffect), entao basta tirar o item do estado local apos o DELETE.
  async function remove(image: MediaExtra) {
    if (!window.confirm(`Excluir a imagem "${image.alt || image.filename}"? Esta ação não pode ser desfeita.`)) return
    setBusy(image.id); setError(''); setMessage('')
    try {
      await requestJSON(`/api/media/${image.id}`, { method: 'DELETE' })
      setImages(previous => previous.filter(m => m.id !== image.id))
      setTotal(t => Math.max(0, t - 1))
      setMessage('Imagem excluída.')
    } catch (cause) { setError((cause as Error).message) } finally { setBusy(undefined) }
  }
  const visible = soSemAlt ? images.filter(semDescricao) : images
  return <div className="bb-admin"><section className="bb-page">
    <div className="ph"><h1>Mídia</h1><label className="btn"><span>Enviar imagens</span><input type="file" hidden accept="image/*" multiple disabled={loading} onChange={e => void upload(e.target.files)} /></label></div>
    <p className="sub">Biblioteca de imagens do site. Envie novas e escreva a descrição (alt) de cada uma, que ajuda o Google e os leitores de tela. {total ? <b>{total} imagens.</b> : null}</p>
    <div className="toolbar"><label className="bb-check"><input type="checkbox" checked={soSemAlt} onChange={e => setSoSemAlt(e.target.checked)} />Só sem descrição (nesta página)</label><span className="sp" /><input className="inp search" type="search" aria-label="Buscar imagem pelo nome do produto" placeholder="Buscar pelo nome do produto…" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} /></div>
    {error ? <p className="bb-error" role="alert">{error}</p> : null}{message ? <p className="bb-success" role="status">{message}</p> : null}{loading ? <p role="status">Carregando imagens…</p> : null}
    <div className="bb-midia-grid">{visible.map(image => {
      const falta = semDescricao(image)
      // Card clicavel abre o editor da descricao; vira <div role="button"> (em vez
      // de <button>) para o Excluir poder ser um botao de verdade dentro dele.
      return <div className={`bb-midia-card ${falta ? 'falta' : ''}`} key={image.id} role="button" tabIndex={0} aria-label={`Editar descrição de ${image.filename || 'imagem'}`} onClick={() => setEditing(image)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditing(image) } }}>
        <span className="bb-midia-thumb">{image.url ? <img src={image.url} alt="" loading="lazy" /> : <span className="nofoto">Sem imagem</span>}</span>
        <span className="bb-midia-nome">{image.filename}</span>
        {falta ? <span className="bb-midia-falta">Sem descrição</span> : <span className="bb-midia-alt" title={image.alt || ''}>{image.alt}</span>}
        <div className="ra" style={{ visibility: 'visible' }} onClick={e => e.stopPropagation()}><button type="button" className="lnk" disabled={busy === image.id} onClick={() => setEditing(image)}>Editar</button>{canDelete ? <><span>|</span><button type="button" className="lnk red" disabled={busy === image.id} onClick={() => void remove(image)}>Excluir</button></> : null}</div>
      </div>
    })}{!visible.length && !loading ? <p className="empty">{soSemAlt ? 'Todas as imagens desta página têm descrição.' : 'Nenhuma imagem encontrada.'}</p> : null}</div>
    <div className="bb-midia-pager"><button type="button" className="btn sm ghost" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Anterior</button><span>{page} de {Math.max(1, pages)}</span><button type="button" className="btn sm ghost" disabled={page >= pages || loading} onClick={() => setPage(page + 1)}>Próxima</button></div>
    {editing ? <MidiaAltEditor media={editing} canUpdate={canUpdate} onClose={() => setEditing(undefined)} onSaved={onSaved} /> : null}
  </section></div>
}
