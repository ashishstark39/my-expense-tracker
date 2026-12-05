import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { IconArrowLeft, IconBackspace, IconTrash } from '@tabler/icons-react'
import { useData } from '../data'
import { iconFor } from '../lib/icons'
import { getPref, setPref } from '../lib/store'
import { todayISO } from '../lib/periods'
import { Segmented } from '../components/Segmented'
import type { TxType } from '../types'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']

function display(s: string): string {
  if (!s) return '0'
  const [i, d] = s.split('.')
  const gi = Number(i || '0').toLocaleString('en-IN')
  return d === undefined ? gi : `${gi}.${d}`
}

export default function Add() {
  const { id } = useParams()
  const nav = useNavigate()
  const { household, people, categories, incomeSources, transactions, addTx, updateTx, deleteTx } = useData()
  const editing = id ? transactions.find((t) => t.id === id) : undefined

  const [type, setType] = useState<TxType>(editing?.type ?? 'expense')
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '')
  const [catId, setCatId] = useState<string | null>(editing?.category_id ?? getPref('et.lastCat'))
  const [srcId, setSrcId] = useState<string | null>(editing?.income_source_id ?? null)
  // undefined = not chosen yet, null = Shared
  const [paidBy, setPaidBy] = useState<string | null | undefined>(editing ? editing.paid_by_person_id : undefined)
  const [date, setDate] = useState(editing?.date ?? todayISO())
  const [note, setNote] = useState(editing?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(!!editing)
  const [overflowing, setOverflowing] = useState(false)
  const chipsRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useLayoutEffect(() => {
    const el = chipsRef.current
    if (el && !expanded) setOverflowing(el.scrollHeight > el.clientHeight + 1)
  }, [expanded, type, categories.length])

  if (id && !editing) {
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
  const ready =
    value > 0 &&
    note.trim().length > 0 &&
    (type === 'expense' ? !!catId && cats.some((c) => c.id === catId) && paidBy !== undefined : !!srcId)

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
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    const row = {
      household_id: household.id,
      type,
      amount: value,
      date,
      category_id: type === 'expense' ? catId : null,
      income_source_id: type === 'credit' ? srcId : null,
      paid_by_person_id: type === 'expense' ? paidBy ?? null : null,
      note: note.trim() || null,
    }
    const res = editing ? await updateTx(editing.id, row) : await addTx(row)
    if (res.error) {
      setError(res.error)
      setBusy(false)
      return
    }
    if (type === 'expense' && catId) setPref('et.lastCat', catId)
    nav('/')
  }

  async function remove() {
    if (!editing || !window.confirm('Delete this entry?')) return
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
      <Segmented
        value={type}
        options={[{ value: 'expense', label: 'Expense' }, { value: 'credit', label: 'Credit' }]}
        onChange={setType}
      />
      <div className="amount" aria-live="polite"><span>₹</span>{display(amount)}</div>

      <div ref={chipsRef} className={`chips ${type === 'expense' && !expanded ? 'collapsed' : ''}`} role="group" aria-label={type === 'expense' ? 'Category' : 'Income source'}>
        {type === 'expense'
          ? cats.map((c) => {
              const Icon = iconFor(c.icon)
              return (
                <button key={c.id} className={`chip ${c.id === catId ? 'on' : ''}`} style={c.id === catId ? { background: c.color, borderColor: c.color, color: '#fff' } : undefined} onClick={() => setCatId(c.id)}>
                  <Icon size={16} stroke={1.75} />{c.name}
                </button>
              )
            })
          : sources.map((s) => (
              <button key={s.id} className={`chip ${s.id === srcId ? 'on' : ''}`} onClick={() => setSrcId(s.id)}>{s.name}</button>
            ))}
      </div>

      {type === 'expense' && (overflowing || expanded) && (
        <button type="button" className="more-btn" onClick={() => setExpanded((v) => !v)}>{expanded ? 'Show fewer' : 'More categories'}</button>
      )}

      {type === 'expense' && (
        <div className="chips" role="group" aria-label="Paid by">
          <span className="chips-label">Paid by (required)</span>
          {people.map((p) => (
            <button key={p.id} className={`chip ${paidBy === p.id ? 'on' : ''}`} style={paidBy === p.id ? { background: p.color, borderColor: p.color, color: '#fff' } : undefined} onClick={() => setPaidBy(p.id)}>{p.name}</button>
          ))}
          <button className={`chip ${paidBy === null ? 'on' : ''}`} onClick={() => setPaidBy(null)}>Shared</button>
        </div>
      )}

      <div className="meta-row">
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="text" aria-label="Note" placeholder="Note (required)" required value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <div className="keypad">
        {KEYS.map((k) => (
          <button key={k} onClick={() => press(k)} aria-label={k === 'back' ? 'Delete digit' : k}>
            {k === 'back' ? <IconBackspace size={24} /> : k}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary full" disabled={!ready || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
    </div>
  )
}
