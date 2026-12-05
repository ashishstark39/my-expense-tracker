import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconArrowLeft } from '@tabler/icons-react'
import { useData } from '../data'
import { fmt } from '../lib/format'
import { TxRow } from '../components/TxRow'

const PAGE = 100

export default function Search() {
  const nav = useNavigate()
  const { transactions, categories, catMap, srcMap, personMap } = useData()
  const [text, setText] = useState('')
  const [type, setType] = useState<'all' | 'expense' | 'credit'>('all')
  const [cat, setCat] = useState('all')
  const [limit, setLimit] = useState(PAGE)

  const results = useMemo(() => {
    const q = text.trim().toLowerCase()
    return transactions.filter((t) => {
      if (type !== 'all' && t.type !== type) return false
      if (cat !== 'all' && t.category_id !== cat) return false
      if (!q) return true
      const hay = [
        t.note,
        t.category_id ? catMap.get(t.category_id)?.name : null,
        t.income_source_id ? srcMap.get(t.income_source_id)?.name : null,
        t.paid_by_person_id ? personMap.get(t.paid_by_person_id)?.name : t.type === 'expense' ? 'not set' : null,
        t.date,
        String(t.amount),
      ].filter(Boolean).join(' ').toLowerCase()
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [transactions, text, type, cat, catMap, srcMap, personMap])

  const spent = results.reduce((s, t) => (t.type === 'expense' ? s + t.amount : s), 0)
  const credited = results.reduce((s, t) => (t.type === 'credit' ? s + t.amount : s), 0)

  return (
    <div className="page">
      <header className="page-head">
        <button className="icon-btn" onClick={() => nav(-1)} aria-label="Back"><IconArrowLeft size={24} /></button>
        <h1>Search</h1>
        <span style={{ width: 44 }} />
      </header>
      <input className="search-input" type="search" autoFocus placeholder="Note, category, person, amount, date" value={text} onChange={(e) => { setText(e.target.value); setLimit(PAGE) }} />
      <div className="filters">
        <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="all">All types</option><option value="expense">Expenses</option><option value="credit">Credits</option>
        </select>
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.archived ? ' (archived)' : ''}</option>)}
        </select>
      </div>
      <p className="muted small">
        {results.length} {results.length === 1 ? 'entry' : 'entries'}
        {spent > 0 && ` · ${fmt(spent)} out`}
        {credited > 0 && ` · ${fmt(credited)} in`}
      </p>
      <section className="card">
        {results.length === 0 ? (
          <p className="muted small">Nothing matches.</p>
        ) : (
          <div className="tx-list">
            {results.slice(0, limit).map((t) => <TxRow key={t.id} tx={t} onClick={() => nav(`/edit/${t.id}`)} />)}
          </div>
        )}
        {results.length > limit && <button className="btn ghost full" onClick={() => setLimit((l) => l + PAGE)}>Show more</button>}
      </section>
    </div>
  )
}
