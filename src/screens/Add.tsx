import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IconArrowLeft, IconBackspace, IconPhoto, IconTrash, IconX } from '@tabler/icons-react'
import { useData } from '../data'
import { iconFor } from '../lib/icons'
import { todayISO } from '../lib/periods'
import { compressImage, photoUrl, removePhoto, uploadPhoto } from '../lib/photo'
import { haptic } from '../lib/haptic'
import { Segmented } from '../components/Segmented'
import type { TxType } from '../types'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']

type Field = 'amount' | 'chips' | 'split' | 'payer' | 'note'

function display(s: string): string {
  if (!s) return '0'
  const [i, d] = s.split('.')
  const gi = Number(i || '0').toLocaleString('en-IN')
  return d === undefined ? gi : `${gi}.${d}`
}

export default function Add() {
  const { id } = useParams()
  const nav = useNavigate()
  const { household, people, categories, catMap, incomeSources, allTransactions, addTx, updateTx, deleteTx } = useData()
  const editing = id ? allTransactions.find((t) => t.id === id) : undefined

  const [type, setType] = useState<TxType>(editing?.type ?? 'expense')
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '')
  const [catId, setCatId] = useState<string | null>(editing?.category_id ?? null)
  const [srcId, setSrcId] = useState<string | null>(editing?.income_source_id ?? null)
  const [paidBy, setPaidBy] = useState<string | null>(editing?.paid_by_person_id ?? null)
  const [date, setDate] = useState(editing?.date ?? todayISO())
  const [note, setNote] = useState(editing?.note ?? '')
  const [photoPath, setPhotoPath] = useState<string | null>(editing?.photo_path ?? null)
  const [newPhoto, setNewPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [split, setSplit] = useState(false)
  const [parts, setParts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(!!editing)
  const [overflowing, setOverflowing] = useState(false)
  const chipsRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const missing = !!id && !editing

  // Always-visible scroll indicator for the top section (iOS hides native scrollbars).
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      const over = scrollHeight > clientHeight + 1
      if (trackRef.current) trackRef.current.hidden = !over
      if (!over || !thumbRef.current) return
      const h = Math.max(clientHeight / scrollHeight, 0.12)
      const pos = scrollTop / (scrollHeight - clientHeight)
      thumbRef.current.style.height = `${h * 100}%`
      thumbRef.current.style.top = `${pos * (1 - h) * 100}%`
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    if (bodyRef.current) ro.observe(bodyRef.current)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [missing])

  useEffect(() => {
    if (newPhoto) {
      const u = URL.createObjectURL(newPhoto)
      setPreview(u)
      return () => URL.revokeObjectURL(u)
    }
    if (!photoPath) return setPreview(null)
    let live = true
    void photoUrl(photoPath).then((u) => live && setPreview(u))
    return () => { live = false }
  }, [newPhoto, photoPath])

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    if (!navigator.onLine) return setError('Photos need a connection. Save the entry now and add the photo later.')
    setError(null)
    try {
      setNewPhoto(await compressImage(file))
    } catch {
      setError('Could not read that photo.')
    }
  }

  function dropPhoto() {
    setNewPhoto(null)
    setPhotoPath(null)
  }

  useLayoutEffect(() => {
    const el = chipsRef.current
    if (el && !expanded) setOverflowing(el.scrollHeight > el.clientHeight + 1)
  }, [expanded, type, categories.length])

  if (missing) {
    return (
      <div className="page">
        <p className="muted">That entry no longer exists.</p>
        <button className="btn" onClick={() => nav('/')}>Back to Home</button>
      </div>
    )
  }

  const cats = categories.filter((c) => !c.archived || c.id === editing?.category_id)
  const sources = incomeSources
  const value = Number(amount || '0')
  const splitOn = split && type === 'expense' && !editing
  const partList = Object.entries(parts).map(([id, v]) => ({ id, cents: Math.round(Number(v || '0') * 100) }))
  const splitCents = partList.reduce((a, x) => a + x.cents, 0)
  const remaining = Math.round(value * 100) - splitCents
  const splitOk = partList.length >= 2 && partList.every((x) => x.cents > 0) && remaining === 0
  const problem: [Field, string] | null =
    value <= 0 ? ['amount', 'Enter an amount.']
    : type === 'credit' && !srcId ? ['chips', 'Choose an income source.']
    : type === 'expense' && splitOn && partList.length < 2 ? ['chips', 'Pick at least two categories to split across.']
    : type === 'expense' && splitOn && !splitOk ? ['split', 'The split amounts must add up to the total.']
    : type === 'expense' && !splitOn && !(catId && cats.some((c) => c.id === catId)) ? ['chips', 'Choose a category.']
    : paidBy === null ? ['payer', type === 'expense' ? 'Choose who paid.' : 'Choose who it is credited to.']
    : !note.trim() ? ['note', 'Add a note.']
    : null
  // After a failed Save, keep pointing at whatever is still missing.
  const bad = (f: Field) => (tried && problem?.[0] === f ? ' invalid' : '')
  const shownError = (tried && problem?.[1]) || error

  function reveal(f: Field) {
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-field="${f}"]`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (f === 'note') el.focus({ preventScroll: true })
  }

  function togglePart(id: string) {
    setParts((p) => {
      const { [id]: gone, ...rest } = p
      return gone !== undefined ? rest : { ...p, [id]: '' }
    })
  }

  function divideEqually() {
    const ids = Object.keys(parts)
    if (ids.length === 0 || value <= 0) return
    const total = Math.round(value * 100)
    const base = Math.floor(total / ids.length)
    const extra = total - base * ids.length
    setParts(Object.fromEntries(ids.map((id, i) => [id, ((base + (i < extra ? 1 : 0)) / 100).toFixed(2)])))
  }

  function press(k: string) {
    setAmount((s) => {
      if (k === 'back') return s.slice(0, -1)
      if (k === '.') return s.includes('.') ? s : (s || '0') + '.'
      const [i, d] = s.split('.')
      if (d !== undefined) return d.length >= 2 ? s : s + k
      if (i.length >= 9) return s
      return i === '0' ? k : s + k
    })
  }

  async function save() {
    if (busy) return
    if (problem) {
      setTried(true)
      setError(null)
      reveal(problem[0])
      return
    }
    haptic()
    setBusy(true)
    setError(null)
    let path = photoPath
    if (newPhoto) {
      try {
        path = await uploadPhoto(household.id, newPhoto)
      } catch (e) {
        setError(`Photo upload failed: ${e instanceof Error ? e.message : 'try again'}`)
        setBusy(false)
        return
      }
    }
    if (splitOn) {
      // One entry per category, same date, note and payer. The photo stays on the first one.
      let saved = 0
      for (const part of partList) {
        const r = await addTx({
          household_id: household.id, type: 'expense', amount: part.cents / 100, date,
          category_id: part.id, income_source_id: null, paid_by_person_id: paidBy,
          note: note.trim(), photo_path: saved === 0 ? path : null,
        })
        if (r.error) {
          setError(`${r.error}${saved ? ` (${saved} of ${partList.length} parts were saved, check Home before retrying)` : ''}`)
          setBusy(false)
          return
        }
        saved++
      }
      nav('/')
      return
    }
    const row = {
      household_id: household.id,
      type,
      amount: value,
      date,
      category_id: type === 'expense' ? catId : null,
      income_source_id: type === 'credit' ? srcId : null,
      paid_by_person_id: paidBy,
      note: note.trim() || null,
      photo_path: path,
    }
    const res = editing ? await updateTx(editing.id, row) : await addTx(row)
    if (res.error) {
      setError(res.error)
      setBusy(false)
      return
    }
    const old = editing?.photo_path
    if (old && old !== path) void removePhoto(old)
    nav('/')
  }

  async function remove() {
    if (!editing || !window.confirm('Delete this entry?')) return
    haptic()
    setBusy(true)
    const res = await deleteTx(editing.id)
    if (res.error) {
      setError(res.error)
      setBusy(false)
      return
    }
    nav('/')
  }

  return (
    <div className="page add">
      {editing && (
        <header className="page-head">
          <button className="icon-btn" onClick={() => nav(-1)} aria-label="Back"><IconArrowLeft size={24} /></button>
          <h1>Edit entry</h1>
          <button className="icon-btn danger" onClick={() => void remove()} aria-label="Delete entry"><IconTrash size={22} /></button>
        </header>
      )}
      <div className="add-scroll-wrap">
      <div ref={scrollRef} className="add-scroll">
      <div ref={bodyRef} className="add-body">
      <Segmented
        value={type}
        options={[{ value: 'expense', label: 'Expense' }, { value: 'credit', label: 'Credit' }]}
        onChange={setType}
      />
      <div data-field="amount" className={`amount${bad('amount')}`} aria-live="polite"><span>₹</span>{display(amount)}</div>

      <div ref={chipsRef} data-field="chips" className={`chips ${type === 'expense' && !expanded ? 'collapsed' : ''}${bad('chips')}`} role="group" aria-label={type === 'expense' ? 'Category' : 'Income source'}>
        {type === 'expense'
          ? cats.map((c) => {
              const Icon = iconFor(c.icon)
              const on = splitOn ? c.id in parts : c.id === catId
              return (
                <button key={c.id} className={`chip ${on ? 'on' : ''}`} style={on ? { background: c.color, borderColor: c.color, color: '#fff' } : undefined} aria-pressed={on} onClick={() => (splitOn ? togglePart(c.id) : setCatId(c.id))}>
                  <Icon size={16} stroke={1.75} />{c.name}
                </button>
              )
            })
          : sources.map((s) => (
              <button key={s.id} className={`chip ${s.id === srcId ? 'on' : ''}`} onClick={() => { setSrcId(s.id); if (s.person_id && !paidBy) setPaidBy(s.person_id) }}>{s.name}</button>
            ))}
      </div>

      {type === 'expense' && (overflowing || expanded) && (
        <button type="button" className="more-btn" onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show fewer' : 'More categories'}</button>
      )}

      {type === 'expense' && !editing && (
        <button type="button" className="more-btn" aria-pressed={split} onClick={() => setSplit((v) => !v)}>{split ? 'Cancel split' : 'Split across categories'}</button>
      )}
      {splitOn && (
        <div data-field="split" className={`split-box${bad('split')}`}>
          {partList.length < 2 && <p className="muted small">Pick two or more categories above, then enter an amount for each.</p>}
          {partList.map((x) => (
            <label key={x.id} className="split-row">
              <span><span className="dot" style={{ background: catMap.get(x.id)?.color }} /> {catMap.get(x.id)?.name}</span>
              <input type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" value={parts[x.id]} onChange={(e) => setParts({ ...parts, [x.id]: e.target.value })} aria-label={`Amount for ${catMap.get(x.id)?.name}`} />
            </label>
          ))}
          {partList.length >= 2 && (
            <div className="row-between">
              <small className={remaining === 0 ? 'pos' : remaining < 0 ? 'neg' : 'muted'}>
                {remaining === 0 ? 'Fully divided' : remaining > 0 ? `₹${(remaining / 100).toLocaleString('en-IN')} left to divide` : `₹${(-remaining / 100).toLocaleString('en-IN')} too much`}
              </small>
              <button type="button" className="btn ghost" onClick={divideEqually}>Divide equally</button>
            </div>
          )}
        </div>
      )}

      {(
        <div data-field="payer" className={`chips${bad('payer')}`} role="group" aria-label={type === 'expense' ? 'Paid by' : 'Credited to'}>
          <span className="chips-label">{type === 'expense' ? 'Paid by (required)' : 'Credited to (required)'}</span>
          {people.map((p) => (
            <button key={p.id} className={`chip ${paidBy === p.id ? 'on' : ''}`} style={paidBy === p.id ? { background: p.color, borderColor: p.color, color: '#fff' } : undefined} onClick={() => setPaidBy(p.id)}>{p.name}</button>
          ))}
        </div>
      )}

      <div className="meta-row">
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="note-wrap">
          <input data-field="note" className={bad('note').trim() || undefined} type="text" aria-label="Note" placeholder="Note (required)" required value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} aria-label="Add photo (optional)"><IconPhoto size={22} /></button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      </div>
      {(newPhoto || photoPath) && (
        <div className="photo-thumb">
          {preview ? <a href={preview} target="_blank" rel="noreferrer"><img src={preview} alt="Attached photo" /></a> : <span className="muted small">Loading photo…</span>}
          <button type="button" className="icon-btn" onClick={dropPhoto} aria-label="Remove photo"><IconX size={18} /></button>
        </div>
      )}
      </div>
      </div>
      <div ref={trackRef} className="scroll-track" aria-hidden="true" hidden><div ref={thumbRef} className="scroll-thumb" /></div>
      </div>

      <div className="add-dock">
        <div className="keypad">
          {KEYS.map((k) => (
            <button key={k} onClick={() => press(k)} aria-label={k === 'back' ? 'Delete digit' : k}>
              {k === 'back' ? <IconBackspace size={24} /> : k}
            </button>
          ))}
        </div>
        {shownError && <p className="error" role="alert">{shownError}</p>}
        <button className="btn primary full" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  )
}
