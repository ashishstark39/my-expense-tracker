import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { IconX } from '@tabler/icons-react'
import { useData } from '../data'
import { fmt, fmtPct } from '../lib/format'
import { addDays, iso, lastN, prevPeriod, type Period } from '../lib/periods'
import { balanceBefore, type Summary } from '../lib/stats'
import type { Granularity, Household, Transaction } from '../types'
import { TxRow } from './TxRow'

export type SheetKind = 'balance' | 'income' | 'spent' | 'kept' | 'left' | 'daily' | 'change'

interface Props {
  kind: SheetKind
  period: Period
  txs: Transaction[]
  sum: Summary
  prevSum: Summary
  carried: number
  balance: number
  leftTotal: number
  daysElapsed: number
  cfg: Pick<Household, 'week_start' | 'quarter_mode'>
  onClose: () => void
  onOpenTx: (id: string) => void
}

const TITLES: Record<SheetKind, string> = {
  balance: 'Total balance',
  income: 'Income',
  spent: 'Spent',
  kept: 'Invested + saved',
  left: 'Left',
  daily: 'Daily average',
  change: 'Compared with last period',
}

function Line({ label, value, sub, strong, tone }: { label: string; value: string; sub?: string; strong?: boolean; tone?: 'pos' | 'neg' }) {
  return (
    <div className={`kv ${strong ? 'total' : ''}`}>
      <span>{label}{sub && <small className="muted"> {sub}</small>}</span>
      <span className={tone ?? ''}>{value}</span>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h3 className="sheet-h">{title}</h3>
      {children}
    </>
  )
}

export function TileSheet(p: Props) {
  const { catMap, srcMap, transactions } = useData()
  const closeRef = useRef<HTMLButtonElement>(null)
  const { onClose } = p

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const spentTxs = useMemo(() => p.txs.filter((t) => t.type === 'expense' && t.category_id && catMap.get(t.category_id)?.kind === 'expense'), [p.txs, catMap])
  const keptTxs = useMemo(() => p.txs.filter((t) => t.type === 'expense' && t.category_id && catMap.get(t.category_id)?.kind !== 'expense'), [p.txs, catMap])
  const creditTxs = useMemo(() => p.txs.filter((t) => t.type === 'credit'), [p.txs])

  const byCategory = (list: Transaction[]) => {
    const m = new Map<string, { amount: number; count: number }>()
    for (const t of list) {
      const k = t.category_id as string
      const cur = m.get(k) ?? { amount: 0, count: 0 }
      cur.amount += t.amount
      cur.count++
      m.set(k, cur)
    }
    return [...m.entries()].sort((a, b) => b[1].amount - a[1].amount)
  }

  const bySource = useMemo(() => {
    const m = new Map<string, { amount: number; count: number }>()
    for (const t of creditTxs) {
      const k = t.income_source_id as string
      const cur = m.get(k) ?? { amount: 0, count: 0 }
      cur.amount += t.amount
      cur.count++
      m.set(k, cur)
    }
    return [...m.entries()].sort((a, b) => b[1].amount - a[1].amount)
  }, [creditTxs])

  // Balance carried into each recent period, so the carry forward can be traced.
  const history = useMemo(() => {
    if (p.kind !== 'balance') return []
    return lastN(p.period.gran as Granularity, prevPeriod(p.period, p.cfg).start, 4, p.cfg)
      .reverse()
      .map((per) => ({ per, closing: balanceBefore(transactions, iso(addDays(per.end, 1))), opening: balanceBefore(transactions, per.startISO) }))
  }, [p.kind, p.period, p.cfg, transactions])

  const entries = (list: Transaction[]) => (
    <div className="tx-list">
      {list.slice(0, 60).map((t) => <TxRow key={t.id} tx={t} onClick={() => p.onOpenTx(t.id)} />)}
      {list.length > 60 && <p className="muted small">Showing the latest 60 of {list.length}. Use Search for the rest.</p>}
    </div>
  )

  const catRows = (rows: [string, { amount: number; count: number }][], total: number) => (
    <div>
      {rows.map(([id, v]) => (
        <div key={id} className="kv">
          <span><span className="dot" style={{ background: catMap.get(id)?.color }} /> {catMap.get(id)?.name} <small className="muted">{v.count} {v.count === 1 ? 'entry' : 'entries'}</small></span>
          <span>{fmt(v.amount)} <small className="muted">{total > 0 ? `${Math.round((v.amount / total) * 100)}%` : ''}</small></span>
        </div>
      ))}
    </div>
  )

  let body: ReactNode = null
  if (p.kind === 'balance') {
    body = (
      <>
        <Line label="Carried over from before" value={fmt(p.carried)} tone={p.carried < 0 ? 'neg' : undefined} sub={p.carried === 0 ? 'nothing earlier' : undefined} />
        <Line label={`Income in ${p.period.label}`} value={fmt(p.sum.income)} />
        <Line label="Total balance" value={fmt(p.balance)} strong />
        <p className="muted small">Carried over is every credit ever added, minus every expense, investment and saving before {p.period.label}.</p>
        {history.length > 0 && (
          <Group title="How it carried forward">
            {history.map(({ per, closing, opening }) => (
              <Line key={per.startISO} label={per.label} sub={`started with ${fmt(opening)}`} value={`ended with ${fmt(closing)}`} />
            ))}
          </Group>
        )}
      </>
    )
  } else if (p.kind === 'income') {
    body = (
      <>
        <Group title="By source">
          {bySource.length === 0 ? <p className="muted small">No income in this period.</p> : bySource.map(([id, v]) => (
            <Line key={id} label={srcMap.get(id)?.name ?? 'Other'} sub={`${v.count} ${v.count === 1 ? 'credit' : 'credits'}`} value={fmt(v.amount)} />
          ))}
          <Line label="Total income" value={fmt(p.sum.income)} strong />
        </Group>
        {creditTxs.length > 0 && <Group title="Entries">{entries(creditTxs)}</Group>}
      </>
    )
  } else if (p.kind === 'spent') {
    body = (
      <>
        <Group title="By category">
          {spentTxs.length === 0 ? <p className="muted small">No spending in this period.</p> : catRows(byCategory(spentTxs), p.sum.spent)}
          <Line label="Total spent" value={fmt(p.sum.spent)} strong />
        </Group>
        {spentTxs.length > 0 && <Group title="Entries">{entries(spentTxs)}</Group>}
      </>
    )
  } else if (p.kind === 'kept') {
    body = (
      <>
        <Group title="By category">
          {keptTxs.length === 0 ? <p className="muted small">Nothing invested or saved in this period.</p> : catRows(byCategory(keptTxs), p.sum.kept)}
          <Line label="Total invested + saved" value={fmt(p.sum.kept)} strong />
        </Group>
        {keptTxs.length > 0 && <Group title="Entries">{entries(keptTxs)}</Group>}
      </>
    )
  } else if (p.kind === 'left') {
    body = (
      <>
        <Line label="Total balance" value={fmt(p.balance)} />
        <Line label="Spent" value={`− ${fmt(p.sum.spent)}`} />
        <Line label="Invested + saved" value={`− ${fmt(p.sum.kept)}`} />
        <Line label="Left" value={fmt(p.leftTotal)} strong tone={p.leftTotal < 0 ? 'neg' : undefined} />
        <p className="muted small">Left is what remains of your total balance after spending and putting money into investments and savings.</p>
      </>
    )
  } else if (p.kind === 'daily') {
    body = (
      <>
        <Line label="Spent" value={fmt(p.sum.spent)} />
        <Line label="Days counted" value={String(p.daysElapsed)} />
        <Line label="Daily average" value={fmt(p.sum.spent / p.daysElapsed)} strong />
        <p className="muted small">Investments and savings are not counted as spending.</p>
      </>
    )
  } else {
    const diff = p.sum.spent - p.prevSum.spent
    body = (
      <>
        <Line label="This period" value={fmt(p.sum.spent)} />
        <Line label="Last period" value={fmt(p.prevSum.spent)} />
        <Line label="Difference" value={`${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmt(Math.abs(diff))}`} strong tone={diff > 0 ? 'neg' : diff < 0 ? 'pos' : undefined} />
        {p.prevSum.spent > 0 && <p className="muted small">{fmtPct((diff / p.prevSum.spent) * 100)} compared with last period.</p>}
      </>
    )
  }

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={TITLES[p.kind]} onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2>{TITLES[p.kind]} <small className="muted">{p.period.label}</small></h2>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close"><IconX size={22} /></button>
        </div>
        {body}
      </div>
    </div>
  )
}
