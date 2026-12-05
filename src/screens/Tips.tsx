import { useMemo } from 'react'
import { useData } from '../data'
import { usePeriod } from '../lib/usePeriod'
import { computeTips } from '../lib/tips'
import { prevPeriod } from '../lib/periods'
import { fmt } from '../lib/format'
import { GRAN_OPTIONS, Segmented } from '../components/Segmented'

export default function Tips() {
  const { transactions, catMap, incomeSources, household, budgetMap: allBudgets, scoped } = useData()
  const budgetMap = useMemo(() => (scoped ? new Map<string, number>() : allBudgets), [scoped, allBudgets])
  const { gran, setGran, period, cfg } = usePeriod('month')
  const res = useMemo(
    () => computeTips({ txs: transactions, period, prev: prevPeriod(period, cfg), catMap, sources: incomeSources, household, budgetMap }),
    [transactions, period, cfg, catMap, incomeSources, household, budgetMap],
  )
  const pct = res.savingsRate === null ? 0 : Math.min(100, Math.max(0, (res.savingsRate / res.target) * 100))

  return (
    <div className="page">
      <header className="page-head"><h1>Tips</h1></header>
      <Segmented value={gran} options={GRAN_OPTIONS} onChange={setGran} />
      <p className="muted small">{period.label}</p>

      <section className="card">
        <div className="row-between">
          <h2>Savings rate</h2>
          <strong>{res.savingsRate === null ? '—' : `${Math.round(res.savingsRate)}%`}</strong>
        </div>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress to savings target">
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="muted small" style={{ marginTop: 8 }}>
          {res.income > 0
            ? `${fmt(res.kept)} kept out of ${fmt(res.income)} income. Target ${res.target}%.`
            : 'Add your income credits to see your savings rate.'}
        </p>
      </section>

      {res.tips.length === 0 && <p className="muted">No tips yet. Add a few more entries and check back.</p>}
      {res.tips.map((t) => (
        <section key={t.id} className={`card tip ${t.tone}`}>
          <h2>{t.title}</h2>
          <p>{t.body}</p>
        </section>
      ))}
    </div>
  )
}
