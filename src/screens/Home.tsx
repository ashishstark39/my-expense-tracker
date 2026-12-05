import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Doughnut } from 'react-chartjs-2'
import { IconSettings, IconX } from '@tabler/icons-react'
import '../components/chartSetup'
import { useData } from '../data'
import { usePeriod } from '../lib/usePeriod'
import { inPeriod, spendByCategory, summarize } from '../lib/stats'
import { fmt, fmtPct } from '../lib/format'
import { prevPeriod, todayISO } from '../lib/periods'
import { GRAN_OPTIONS, Segmented } from '../components/Segmented'
import { PeriodNav } from '../components/PeriodNav'
import { TxRow } from '../components/TxRow'

function Tile({ label, value, tone, sub }: { label: string; value: string; tone?: 'green' | 'red'; sub?: string }) {
  return (
    <div className={`tile ${tone ?? ''}`}>
      <small>{label}</small>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  )
}

export default function Home() {
  const { transactions, catMap } = useData()
  const nav = useNavigate()
  const { gran, setGran, period, cfg, prev, next, canNext } = usePeriod('month')
  const [selected, setSelected] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const txs = useMemo(() => inPeriod(transactions, period), [transactions, period])
  const sum = useMemo(() => summarize(txs, catMap), [txs, catMap])
  const prevSum = useMemo(() => summarize(inPeriod(transactions, prevPeriod(period, cfg)), catMap), [transactions, period, cfg, catMap])
  const byCat = useMemo(() => [...spendByCategory(txs, catMap).entries()].sort((a, b) => b[1].amount - a[1].amount), [txs, catMap])

  const daysElapsed = useMemo(() => {
    const t = todayISO()
    const end = t < period.endISO && t >= period.startISO ? new Date() : period.end
    return Math.max(1, Math.round((end.getTime() - period.start.getTime()) / 86400000) + 1)
  }, [period])
  const change = prevSum.spent > 0 ? ((sum.spent - prevSum.spent) / prevSum.spent) * 100 : null

  const visible = selected ? txs.filter((t) => t.category_id === selected) : txs
  const list = showAll || selected ? visible : visible.slice(0, 15)
  const selCat = selected ? catMap.get(selected) : undefined

  function changeGran(g: typeof gran) {
    setGran(g)
    setSelected(null)
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Home</h1>
        <Link to="/settings" className="icon-btn" aria-label="Settings"><IconSettings size={24} /></Link>
      </header>
      <Segmented value={gran} options={GRAN_OPTIONS} onChange={changeGran} />
      <PeriodNav label={period.label} onPrev={() => { prev(); setSelected(null) }} onNext={() => { next(); setSelected(null) }} canNext={canNext} />

      <div className="tiles">
        {gran === 'week' ? (
          <>
            <Tile label="Spent" value={fmt(sum.spent)} />
            <Tile label="Daily avg" value={fmt(sum.spent / daysElapsed)} />
            <Tile label="Invested + saved" value={fmt(sum.kept)} tone="green" />
            <Tile label="vs last week" value={change === null ? '—' : fmtPct(change)} tone={change === null ? undefined : change > 0 ? 'red' : 'green'} />
          </>
        ) : (
          <>
            <Tile label="Income" value={fmt(sum.income)} />
            <Tile label="Spent" value={fmt(sum.spent)} />
            <Tile label="Invested + saved" value={fmt(sum.kept)} tone="green" />
            <Tile label="Left" value={fmt(sum.left)} tone={sum.left < 0 ? 'red' : undefined} />
          </>
        )}
      </div>

      <section className="card">
        <h2>Spending by category</h2>
        {byCat.length === 0 ? (
          <p className="muted small" style={{ marginTop: 8 }}>No spending in this period.</p>
        ) : (
          <div className="donut-wrap">
            <div className="donut">
              <Doughnut
                data={{
                  labels: byCat.map(([id]) => catMap.get(id)?.name ?? ''),
                  datasets: [{
                    data: byCat.map(([, v]) => v.amount),
                    backgroundColor: byCat.map(([id]) => catMap.get(id)?.color ?? '#888780'),
                    borderWidth: 0,
                    offset: byCat.map(([id]) => (id === selected ? 8 : 0)),
                  }],
                }}
                options={{
                  cutout: '68%',
                  plugins: { legend: { display: false } },
                  onClick: (_e, els) => {
                    const i = els[0]?.index
                    if (i === undefined) return
                    const id = byCat[i][0]
                    setSelected((s) => (s === id ? null : id))
                  },
                }}
              />
              <div className="donut-center"><small>Spent</small><b>{fmt(sum.spent)}</b></div>
            </div>
            <ul className="legend">
              {byCat.map(([id, v]) => (
                <li key={id}>
                  <button className={id === selected ? 'on' : ''} onClick={() => setSelected((s) => (s === id ? null : id))}>
                    <span className="dot" style={{ background: catMap.get(id)?.color }} />
                    <span className="lg-name">{catMap.get(id)?.name}</span>
                    <span className="lg-pct">{Math.round((v.amount / sum.spent) * 100)}%</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="card">
        <div className="row-between">
          <h2>{selCat ? selCat.name : 'Recent transactions'}</h2>
          {selected && <button className="icon-btn" onClick={() => setSelected(null)} aria-label="Clear filter"><IconX size={20} /></button>}
        </div>
        {list.length === 0 ? (
          <p className="muted small" style={{ marginTop: 8 }}>Nothing here yet. Tap Add to log your first entry.</p>
        ) : (
          <div className="tx-list">
            {list.map((t) => <TxRow key={t.id} tx={t} onClick={() => nav(`/edit/${t.id}`)} />)}
          </div>
        )}
        {!selected && !showAll && visible.length > 15 && (
          <button className="btn ghost full" onClick={() => setShowAll(true)}>Show all {visible.length}</button>
        )}
      </section>
    </div>
  )
}
