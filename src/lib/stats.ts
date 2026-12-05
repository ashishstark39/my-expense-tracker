import type { Category, Transaction } from '../types'
import type { Period } from './periods'

export const inPeriod = (txs: Transaction[], p: Period) =>
  txs.filter((t) => t.date >= p.startISO && t.date <= p.endISO)

export interface Summary {
  income: number
  spent: number
  kept: number
  left: number
}

// Investment and savings entries are money kept, never spending.
export function summarize(txs: Transaction[], catMap: Map<string, Category>): Summary {
  let income = 0
  let spent = 0
  let kept = 0
  for (const t of txs) {
    if (t.type === 'credit') income += t.amount
    else {
      const kind = t.category_id ? catMap.get(t.category_id)?.kind : 'expense'
      if (kind === 'expense') spent += t.amount
      else kept += t.amount
    }
  }
  return { income, spent, kept, left: income - spent - kept }
}

export interface CatTotal {
  amount: number
  count: number
}

export function spendByCategory(txs: Transaction[], catMap: Map<string, Category>): Map<string, CatTotal> {
  const m = new Map<string, CatTotal>()
  for (const t of txs) {
    if (t.type !== 'expense' || !t.category_id) continue
    if (catMap.get(t.category_id)?.kind !== 'expense') continue
    const cur = m.get(t.category_id) ?? { amount: 0, count: 0 }
    cur.amount += t.amount
    cur.count += 1
    m.set(t.category_id, cur)
  }
  return m
}

// Money left over from everything before `startISO`: all credits minus all expenses,
// investments and savings included, because that money has left the account.
export function balanceBefore(txs: Transaction[], startISO: string): number {
  let bal = 0
  for (const t of txs) {
    if (t.date >= startISO) continue
    bal += t.type === 'credit' ? t.amount : -t.amount
  }
  return bal
}
