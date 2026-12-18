import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Doughnut } from 'react-chartjs-2'
import { IconEye, IconEyeOff, IconMenu2, IconSearch, IconSettings, IconX } from '@tabler/icons-react'
import '../components/chartSetup'
import { useData } from '../data'
import { usePeriod } from '../lib/usePeriod'
import { balanceBefore, inPeriod, spendByCategory, summarize } from '../lib/stats'
import { fmt, fmtPct } from '../lib/format'
import { prevPeriod, todayISO } from '../lib/periods'
import { GRAN_OPTIONS, Segmented } from '../components/Segmented'
import { PeriodNav } from '../components/PeriodNav'
import { TxRow } from '../components/TxRow'
import { haptic } from '../lib/haptic'
import { getPref } from '../lib/store'
import { Sidebar } from '../components/Sidebar'
import { TileSheet, type SheetKind } from '../components/TileSheet'

function Tile({ label, value, tone, sub, wide, hide, all, onClick }: { label: string; value: string; tone?: 'green' | 'red' | 'amber'; sub?: string; wide?: boolean; hide: boolean; all: boolean; onClick: () => void }) {
  // Follows the header's show-all eye; its own eye can still override it.
  const [shown, setShown] = useState(all)
  useEffect(() => setShown(all), [all])
  const masked = hide && !shown
  return (
    <div className={`tile tile-box ${tone ?? ''} ${wide ? 'wide' : ''} ${hide ? 'has-eye' : ''}`}>
      <button className="tile-main" onClick={() => { haptic(); if (masked) setShown(true); else onClick() }} aria-haspopup={masked ? undefined : 'dialog'}>
        <small>{label}</small>
        <b>{masked ? '₹ ••••' : value}</b>
        {sub && <small>{masked ? '••••' : sub}</small>}
      </button>
      {hide && (
        <button className="tile-eye" onClick={() => { haptic(); setShown((v) => !v) }} aria-label={masked ? `Show ${label}` : `Hide ${label}`} aria-pressed={!masked}>
          {masked ? <IconEye size={20} /> : <IconEyeOff size={20} />}
        </button>
      )}
    </div>
  )
}

export default function Home() {
  const { transactions, catMap, categories, budgetMap, people, scope, scoped } = useData()
  const nav = useNavigate()
  const { gran, setGran, period, cfg, prev, next, canNext } = usePeriod('month')
  const [selected, setSelected] = useState<string | null>(null)
  const [shown, setShown] = useState(5)
  const [topOpen, setTopOpen] = useState(false)
  const [topCount, setTopCount] = useState<Record<string, number>>({})
  const [menu, setMenu] = useState(false)
  const hide = getPref('et.hideAmounts') === '1'
  const [all, setAll] = useState(false)
  const [donutShown, setDonutShown] = useState(false)
  const donutMasked = hide && !donutShown
  const [sheet, setSheet] = useState<SheetKind | null>(null)

  function toggleAll() {
    haptic()
    const v = !all
    setAll(v)
    setDonutShown(v)
  }

  const txs = useMemo(() => inPeriod(transactions, period), [transactions, period])
  const sum = useMemo(() => summarize(txs, catMap), [txs, catMap])
  const prevSum = useMemo(() => summarize(inPeriod(transactions, prevPeriod(period, cfg)), catMap), [transactions, period, cfg, catMap])
  const byCat = useMemo(() => [...spendByCategory(txs, catMap).entries()].sort((a, b) => b[1].amount - a[1].amount), [txs, catMap])

  // All spending entries in the period, biggest first, one list per person (or just the selected person).
  const topGroups = useMemo(() => {
    const spend = txs.filter((t) => t.type === 'expense' && t.category_id && catMap.get(t.category_id)?.kind === 'expense')
    const who = scoped ? people.filter((p) => p.id === scope) : people
    return who.map((p) => ({ id: p.id, name: p.name, list: spend.filter((t) => t.paid_by_person_id === p.id).sort((a, b) => b.amount - a.amount) }))
  }, [txs, catMap, people, scope, scoped])

  const budgetRows = useMemo(() => {
    const factor = gran === 'month' ? 1 : gran === 'quarter' ? 3 : 12 / 52
    const spentMap = new Map(byCat.map(([id, v]) => [id, v.amount]))
    return categories
      .filter((c) => !c.archived && c.kind === 'expense' && budgetMap.has(c.id))
      .map((c) => {
        const limit = (budgetMap.get(c.id) as number) * factor
        const spent = spentMap.get(c.id) ?? 0
        return { c, limit, spent, left: limit - spent }
      })
      .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
  }, [gran, byCat, categories, budgetMap])

  // Whatever was left before this period carries forward into this period's balance.
  const carried = useMemo(() => balanceBefore(transactions, period.startISO), [transactions, period.startISO])
  const balance = sum.income + carried
  const leftTotal = balance - sum.spent - sum.kept
  const leftShare = balance > 0 ? leftTotal / balance : null
  const leftTone = leftTotal < 0 ? 'red' : leftShare === null ? undefined : leftShare < 0.1 ? 'red' : leftShare < 0.25 ? 'amber' : 'green'

  const daysElapsed = useMemo(() => {
    const t = todayISO()
    const end = t < period.endISO && t >= period.startISO ? new Date() : period.end
    return Math.max(1, Math.round((end.getTime() - period.start.getTime()) / 86400000) + 1)
  }, [period])
  const change = prevSum.spent > 0 ? ((sum.spent - prevSum.spent) / prevSum.spent) * 100 : null

  const visible = selected ? txs.filter((t) => t.category_id === selected) : txs
  const list = visible.slice(0, shown)
  const selCat = selected ? catMap.get(selected) : undefined
  const selTotal = selected ? byCat.find(([id]) => id === selected)?.[1].amount : undefined

  function changeGran(g: typeof gran) {
    setGran(g)
    setSelected(null)
    setShown(5)
  }

  return (
    <div className="page">
      <header className="page-head">
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Open menu" aria-haspopup="dialog"><IconMenu2 size={24} /></button>
        <h1>{scoped ? people.find((p) => p.id === scope)?.name ?? 'Home' : 'Combined'}</h1>
        <div>
          {hide && (
            <button className="icon-btn" onClick={toggleAll} aria-label={all ? 'Hide all amounts' : 'Show all amounts'} aria-pressed={all}>
              {all ? <IconEyeOff size={24} /> : <IconEye size={24} />}
            </button>
          )}
          <Link to="/search" className="icon-btn" aria-label="Search"><IconSearch size={24} /></Link>
          <Link to="/settings" className="icon-btn" aria-label="Settings"><IconSettings size={24} /></Link>
        </div>
      </header>
      <Segmented value={gran} options={GRAN_OPTIONS} onChange={changeGran} />
      <PeriodNav label={period.label} onPrev={() => { prev(); setSelected(null) }} onNext={() => { next(); setSelected(null) }} canNext={canNext} />

      <div className="tiles">
        {gran === 'week' ? (
          <>
            <Tile hide={hide} all={all} label="Spent" value={fmt(sum.spent)} onClick={() => setSheet('spent')} />
            <Tile hide={hide} all={all} label="Daily avg" value={fmt(sum.spent / daysElapsed)} onClick={() => setSheet('daily')} />
            <Tile hide={hide} all={all} label="Invested + saved" value={fmt(sum.kept)} tone="green" onClick={() => setSheet('kept')} />
            <Tile hide={hide} all={all} label="vs last week" value={change === null ? '—' : fmtPct(change)} tone={change === null ? undefined : change > 0 ? 'red' : 'green'} onClick={() => setSheet('change')} />
          </>
        ) : (
          <>
            <Tile hide={hide} all={all} label="Total balance" value={fmt(balance)} sub={carried !== 0 ? `incl. ${fmt(carried)} carried over` : undefined} onClick={() => setSheet('balance')} />
            <Tile hide={hide} all={all} label="Income" value={fmt(sum.income)} onClick={() => setSheet('income')} />
            <Tile hide={hide} all={all} label="Spent" value={fmt(sum.spent)} onClick={() => setSheet('spent')} />
            <Tile hide={hide} all={all} label="Invested + saved" value={fmt(sum.kept)} tone="green" onClick={() => setSheet('kept')} />
            <Tile hide={hide} all={all} label="Left" value={fmt(leftTotal)} tone={leftTone} wide onClick={() => setSheet('left')} />
          </>
        )}
      </div>

      {!scoped && budgetRows.length > 0 && (
        <section className="card">
          <h2>Budgets</h2>
          <ul className="plain">
            {budgetRows.map(({ c, limit, spent, left }) => {
              const ratio = spent / limit
              const tone = ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok'
              return (
                <li key={c.id} className="budget">
                  <div className="row-between">
                    <span><span className="dot" style={{ background: c.color }} /> {c.name}</span>
                    <b className={`bud-${tone}`}>{left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`}</b>
                  </div>
                  <div className="progress thin" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(ratio * 100))} aria-label={`${c.name} budget used`}>
                    <i className={`bud-fill-${tone}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                  </div>
                  <small className="muted">{fmt(spent)} of {fmt(limit)}</small>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="row-between">
          <h2>Spending by category</h2>
          {hide && byCat.length > 0 && (
            <button className="icon-btn" onClick={() => { haptic(); setDonutShown((v) => !v) }} aria-label={donutMasked ? 'Show spending amount' : 'Hide spending amount'} aria-pressed={!donutMasked}>
              {donutMasked ? <IconEye size={20} /> : <IconEyeOff size={20} />}
            </button>
          )}
        </div>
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
                  plugins: { legend: { display: false }, tooltip: { enabled: false } },
                  onClick: (_e, els) => {
                    const i = els[0]?.index
                    if (i === undefined) return
                    const id = byCat[i][0]
                    setSelected((s) => (s === id ? null : id))
                  },
                }}
              />
              <div className="donut-center"><small>{selCat ? selCat.name : 'Spent'}</small><b>{donutMasked ? '₹ ••••' : fmt(selTotal ?? sum.spent)}</b></div>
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
          <h2>{selCat ? `${selCat.name} · ${fmt(selTotal ?? visible.reduce((a, t) => a + t.amount, 0))}` : 'Recent transactions'}</h2>
          {selected && <button className="icon-btn" onClick={() => setSelected(null)} aria-label="Clear filter"><IconX size={20} /></button>}
        </div>
        {list.length === 0 ? (
          <p className="muted small" style={{ marginTop: 8 }}>Nothing here yet. Tap Add to log your first entry.</p>
        ) : (
          <div className="tx-list">
            {list.map((t) => <TxRow key={t.id} tx={t} onClick={() => nav(`/edit/${t.id}`)} />)}
          </div>
        )}
        {visible.length > shown && (
          <button className="btn ghost full" onClick={() => setShown((n) => n + 5)}>Load more ({visible.length - shown} left)</button>
        )}
      </section>
      <button className="tile wide" onClick={() => { haptic(); setTopCount({}); setTopOpen(true) }} aria-haspopup="dialog" style={{ marginTop: 12 }}>
        <small>Biggest spends</small>
        <b>Biggest first this {gran}</b>
      </button>
      {topOpen && (
        <div className="sheet-back" onClick={() => setTopOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Biggest spends" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <h2>Biggest spends <small className="muted">{period.label}</small></h2>
              <button className="icon-btn" onClick={() => setTopOpen(false)} aria-label="Close"><IconX size={22} /></button>
            </div>
            {topGroups.every((g) => g.list.length === 0) ? (
              <p className="muted small">No spending in this period.</p>
            ) : topGroups.map((g) => {
              const n = topCount[g.id] ?? 5
              return (
                <div key={g.id}>
                  {topGroups.length > 1 && <h3 className="sheet-h">{g.name}</h3>}
                  <div className="tx-list">
                    {g.list.slice(0, n).map((t) => (
                      <TxRow key={t.id} tx={t} pct={sum.spent > 0 ? (t.amount / sum.spent) * 100 : undefined} onClick={() => nav(`/edit/${t.id}`)} />
                    ))}
                  </div>
                  {g.list.length > n && (
                    <button className="btn ghost full" onClick={() => setTopCount((c) => ({ ...c, [g.id]: n + 5 }))}>Load more ({g.list.length - n} left)</button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {menu && <Sidebar onClose={() => setMenu(false)} />}
      {sheet && (
        <TileSheet
          kind={sheet}
          period={period}
          txs={txs}
          sum={sum}
          prevSum={prevSum}
          carried={carried}
          balance={balance}
          leftTotal={leftTotal}
          daysElapsed={daysElapsed}
          cfg={cfg}
          onClose={() => setSheet(null)}
          onOpenTx={(id) => nav(`/edit/${id}`)}
        />
      )}
    </div>
  )
}
