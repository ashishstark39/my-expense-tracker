import { useMemo } from 'react'
import { Bar } from 'react-chartjs-2'
import '../components/chartSetup'
import { useData } from '../data'
import { usePeriod } from '../lib/usePeriod'
import { inPeriod, spendByCategory, summarize } from '../lib/stats'
import { fmt, fmtPct } from '../lib/format'
import { lastN, prevPeriod } from '../lib/periods'
import { GRAN_OPTIONS, Segmented } from '../components/Segmented'
import { PeriodNav } from '../components/PeriodNav'

const COUNT = { week: 6, month: 6, quarter: 4 } as const
const SHARED_COLOR = '#888780'

const axisFmt = (v: string | number) => {
  const n = Number(v)
  if (n >= 100000) return `${+(n / 100000).toFixed(1)}L`
  if (n >= 1000) return `${+(n / 1000).toFixed(0)}k`
  return String(n)
}

function Split({ rows }: { rows: { key: string; name: string; color: string; amount: number }[] }) {
  const total = rows.reduce((s, r) => s + r.amount, 0)
  if (total <= 0) return <p className="muted small">No data in this period.</p>
  return (
    <>
      <div className="stack" role="img" aria-label="Share by amount">
        {rows.map((r) => <i key={r.key} style={{ width: `${(r.amount / total) * 100}%`, background: r.color }} />)}
      </div>
      <ul className="plain">
        {rows.map((r) => (
          <li key={r.key} className="row-between">
            <span><span className="dot" style={{ background: r.color }} /> {r.name}</span>
            <span>{fmt(r.amount)} <span className="muted small">{Math.round((r.amount / total) * 100)}%</span></span>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function Trends() {
  const { transactions, catMap, personMap, incomeSources } = useData()
  const { gran, setGran, period, cfg, prev, next, canNext } = usePeriod('month')

  const periods = useMemo(() => lastN(gran, period.start, COUNT[gran], cfg), [gran, period, cfg])
  const sums = useMemo(() => periods.map((p) => summarize(inPeriod(transactions, p), catMap)), [periods, transactions, catMap])
  const txs = useMemo(() => inPeriod(transactions, period), [transactions, period])

  const personRows = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of txs) {
      if (t.type !== 'expense' || !t.category_id || catMap.get(t.category_id)?.kind !== 'expense') continue
      const k = t.paid_by_person_id ?? 'shared'
      m.set(k, (m.get(k) ?? 0) + t.amount)
    }
    return [...m.entries()]
      .map(([k, amount]) => ({
        key: k,
        name: k === 'shared' ? 'Not set' : personMap.get(k)?.name ?? 'Unknown',
        color: k === 'shared' ? SHARED_COLOR : personMap.get(k)?.color ?? SHARED_COLOR,
        amount,
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [txs, catMap, personMap])

  const sourceRows = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of txs) if (t.type === 'credit' && t.income_source_id) m.set(t.income_source_id, (m.get(t.income_source_id) ?? 0) + t.amount)
    const palette = ['#185FA5', '#BA7517', '#1D9E75', '#534AB7', '#D4537E']
    return [...m.entries()]
      .map(([id, amount], i) => ({ key: id, name: incomeSources.find((s) => s.id === id)?.name ?? 'Other', color: palette[i % palette.length], amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [txs, incomeSources])

  const changeRows = useMemo(() => {
    const cur = spendByCategory(txs, catMap)
    const prv = spendByCategory(inPeriod(transactions, prevPeriod(period, cfg)), catMap)
    const ids = new Set([...cur.keys(), ...prv.keys()])
    return [...ids]
      .map((id) => {
        const c = cur.get(id)?.amount ?? 0
        const p = prv.get(id)?.amount ?? 0
        return { id, c, p, pct: p > 0 ? ((c - p) / p) * 100 : null }
      })
      .sort((a, b) => Math.abs(b.c - b.p) - Math.abs(a.c - a.p))
  }, [txs, transactions, period, cfg, catMap])

  const prevLabel = gran === 'week' ? 'last week' : gran === 'month' ? 'last month' : 'last quarter'

  return (
    <div className="page">
      <header className="page-head"><h1>Trends</h1></header>
      <Segmented value={gran} options={GRAN_OPTIONS} onChange={setGran} />
      <PeriodNav label={period.label} onPrev={prev} onNext={next} canNext={canNext} />

      <section className="card">
        <h2>Spent vs saved + invested</h2>
        <div className="bar-wrap">
          <Bar
            data={{
              labels: periods.map((p) => p.short),
              datasets: [
                { label: 'Spent', data: sums.map((s) => s.spent), backgroundColor: '#D85A30', borderRadius: 4 },
                { label: 'Saved + invested', data: sums.map((s) => s.kept), backgroundColor: '#1D9E75', borderRadius: 4 },
              ],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10 } } },
              scales: { y: { beginAtZero: true, ticks: { callback: axisFmt }, grid: { color: 'rgba(128,128,128,0.15)' } }, x: { grid: { display: false } } },
            }}
          />
        </div>
      </section>

      <section className="card">
        <h2>Spending by person</h2>
        <Split rows={personRows} />
      </section>

      <section className="card">
        <h2>Income by source</h2>
        <Split rows={sourceRows} />
      </section>

      <section className="card">
        <h2>Category change vs {prevLabel}</h2>
        {changeRows.length === 0 ? (
          <p className="muted small">No spending to compare.</p>
        ) : (
          <ul className="plain">
            {changeRows.map((r) => {
              const cat = catMap.get(r.id)
              const up = r.c > r.p
              return (
                <li key={r.id} className="row-between">
                  <span><span className="dot" style={{ background: cat?.color }} /> {cat?.name}</span>
                  <span>
                    {fmt(r.c)}{' '}
                    <span className={r.c === r.p ? 'muted small' : up ? 'small neg' : 'small pos'}>
                      {r.pct === null ? 'new' : fmtPct(r.pct)}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
