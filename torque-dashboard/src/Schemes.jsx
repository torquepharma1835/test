import { useEffect, useState } from 'react'
import { api, apiBlob } from './api'
import { useLoad } from './ui'
import { get, K } from './loaders'

const TONES = [['#FBBF24', '#0A0A23'], ['#FB7185', '#0A0A23'], ['#38BDF8', '#0A0A23'], ['#34D399', '#0A0A23'], ['#A78BFA', '#0A0A23'], ['#FB923C', '#0A0A23']]

/* The scheme API field names are read defensively: the first one found wins. */
const pick = (o, ...k) => { for (const x of k) if (o?.[x] != null && o[x] !== '') return o[x] }
const filesOf = s => s?.files || s?.attachments || s?.images || []
const fid = f => f == null ? null : typeof f === 'object' ? (f.id ?? f.file_id ?? null) : /^\d+$/.test(String(f)) ? f : null
const norm = s => ({
  raw: s, id: pick(s, 'id', 'scheme_id'), title: pick(s, 'title', 'name', 'scheme_name') || 'Scheme', pinned: !!s?.pinned,
  text: pick(s, 'summary', 'description', 'details', 'text') || '', body: pick(s, 'body', 'description', 'details', 'terms', 'summary') || '',
  from: pick(s, 'starts_on', 'valid_from', 'start_date', 'from_date'), to: pick(s, 'ends_on', 'valid_until', 'valid_to', 'end_date', 'to_date'),
  cover: fid(pick(s, 'cover_file_id', 'cover_id', 'cover', 'cover_file') ?? filesOf(s).find(f => f?.is_cover) ?? filesOf(s)[0]),
})
const dm = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }
const span = s => s.to ? (s.from ? dm(s.from) + ' – ' : 'Till ') + dm(s.to) : ''
const fname = f => f.filename || f.file_name || f.name || 'File'

function Img({ id, className }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let url, ok = true
    apiBlob('/schemes/files/' + id).then(b => { if (ok && b.type.startsWith('image/')) { url = URL.createObjectURL(b); setSrc(url) } }).catch(() => {})
    return () => { ok = false; if (url) URL.revokeObjectURL(url) }
  }, [id])
  return src ? <img src={src} alt="" className={className} loading="lazy" /> : null
}

function Detail({ s, onClose }) {
  const d = useLoad(() => api('/schemes/' + s.id), [s.id])
  const full = d.data ? norm({ ...s.raw, ...d.data }) : s, files = filesOf(d.data || s.raw)
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const isImg = f => /image/i.test(f.content_type || f.mime_type || f.mime || '') || /\.(png|jpe?g|gif|webp)$/i.test(fname(f))
  const isPdf = f => /pdf/i.test(f.content_type || f.mime_type || f.mime || '') || /\.pdf$/i.test(fname(f))
  const save = async f => {
    const w = isPdf(f) ? window.open('about:blank', '_blank') : null     // a PDF opens in a new tab; the tab is opened first so the pop-up blocker allows it
    try {
      const url = URL.createObjectURL(await apiBlob('/schemes/files/' + (f.id ?? f.file_id)))
      if (w) w.location.href = url
      else { const a = document.createElement('a'); a.href = url; a.download = fname(f); a.click() }
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch { if (w) w.close() }
  }
  return <div className="modal" onClick={onClose}><div className="mbox" role="dialog" aria-modal="true" aria-label={full.title} onClick={e => e.stopPropagation()}>
    <button className="mclose" onClick={onClose} aria-label="Close" autoFocus>×</button>
    <h3>{full.title}</h3>{span(full) && <p className="muted">{span(full)}</p>}
    {(full.body || full.text) && <p className="mtext">{full.body || full.text}</p>}
    {d.err && <div className="note lock">{d.err}</div>}
    <div className="mfiles">{files.map((f, i) => { const id = f.id ?? f.file_id; return isImg(f) ? <Img key={id ?? i} id={id} className="mimg" /> : <button key={id ?? i} className="btn small" onClick={() => save(f)}>{isPdf(f) ? 'Open PDF: ' : ''}{fname(f)}</button> })}</div>
  </div></div>
}

/* The schemes run from right to left in a loop (hover or focus pauses them, press one to read it).
   Mine = GET /schemes/mine. People with the schemes:read permission also get All departments = GET /schemes/all. */
export default function Schemes({ canAll }) {
  const [tab, setTab] = useState('mine'), [open, setOpen] = useState(null)
  const d = useLoad(get.sch(tab), [tab], K.sch(tab))
  const list = (Array.isArray(d.data) ? d.data : d.data?.items || d.data?.schemes || []).map(norm).sort((a, b) => b.pinned - a.pinned)
  const head = <div className="sechead"><h2>Top schemes</h2>{!d.loading && <span className="chip">{list.length}</span>}
    {canAll && <div className="seg"><button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>Mine</button><button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>All departments</button></div>}</div>
  if (d.loading && !canAll) return null
  if (d.loading) return <section className="sch">{head}<div className="card note">Loading…</div></section>
  if (!list.length) return <section className="sch">{head}<div className="card note">{d.err ? 'Schemes could not be loaded: ' + d.err : tab === 'all' ? 'No live schemes in any department.' : 'No active schemes for you right now.'}</div></section>
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const base = Array.from({ length: Math.max(1, Math.ceil(8 / list.length)) }, () => list).flat()   // enough cards to fill a wide screen
  const track = still ? base : [...base, ...base]                                                  // the list twice, so the loop has no gap
  return <section className="sch" aria-label="Top schemes">
    {head}
    <div className={'marq' + (still ? ' still' : '')}><div className="mtrack" style={{ '--dur': base.length * 7 + 's' }}>
      {track.map((s, i) => { const dup = !still && i >= base.length, [bg, fg] = TONES[list.indexOf(s) % TONES.length]
        return <button key={i} className="scard" style={{ '--c': bg, '--fg': fg }} tabIndex={dup ? -1 : 0} aria-hidden={dup || undefined} onClick={() => setOpen(s)}>
          {s.cover != null && <Img id={s.cover} />}{s.pinned && <em className="pin">Pinned</em>}<b>{s.title}</b>{span(s) && <small>{span(s)}</small>}{s.text && <small className="sx">{s.text}</small>}</button> })}
    </div></div>
    {open && <Detail s={open} onClose={() => setOpen(null)} />}
  </section>
}
