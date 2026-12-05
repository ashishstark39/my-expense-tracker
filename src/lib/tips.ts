import type { Category, Household, IncomeSource, Transaction } from '../types'
import { fmt, fmtPct } from './format'
import { addDays, iso, parseISO, todayISO, type Period } from './periods'
import { inPeriod, spendByCategory, summarize } from './stats'

export interface Tip {
  id: string
  tone: 'info' | 'warn' | 'good'
  title: string
  body: string
}

export interface TipsResult {
  savingsRate: number | null
  target: number
  kept: number
  income: number
  tips: Tip[]
}

const FOOD_RE = /food|delivery|zomato|swiggy|blinkit|instamart/i
const ESSENTIAL_RE = /family|household|rent|emi|bill|utilit|insurance|school|medical/i

interface Input {
  txs: Transaction[]
  period: Period
  prev: Period
  catMap: Map<string, Category>
  sources: IncomeSource[]
  household: Household
  budgetMap: Map<string, number>
}

export function computeTips({ txs: all, period, catMap, sources, household, prev, budgetMap }: Input): TipsResult {
  const txs = inPeriod(all, period)
  const sum = summarize(txs, catMap)
  const target = Number(household.savings_target_pct)
  const savingsRate = sum.income > 0 ? (sum.kept / sum.income) * 100 : null
  const tips: Tip[] = []

  // Savings gap
  if (savingsRate !== null && savingsRate < target) {
    const gap = (target / 100) * sum.income - sum.kept
    tips.push({
      id: 'gap', tone: 'warn', title: `${fmt(gap)} short of your savings target`,
      body: `You've kept ${Math.round(savingsRate)}% of income against a ${target}% target. Moving ${fmt(gap)} into investments or savings closes the gap.`,
    })
  } else if (savingsRate !== null) {
    tips.push({ id: 'gap', tone: 'good', title: 'Savings target met', body: `You've kept ${Math.round(savingsRate)}% of income, ahead of your ${target}% target.` })
  }

  // Budgets close to or past their limit (only categories with a budget set)
  const bFactor = period.gran === 'month' ? 1 : period.gran === 'quarter' ? 3 : 12 / 52
  const spentNow = spendByCategory(txs, catMap)
  for (const [id, monthly] of budgetMap) {
    const limit = monthly * bFactor
    const spent = spentNow.get(id)?.amount ?? 0
    if (limit <= 0 || spent < limit * 0.8) continue
    const name = catMap.get(id)?.name
    tips.push({
      id: `budget-${id}`, tone: 'warn',
      title: spent >= limit ? `${name} is over budget` : `${name} is at ${Math.round((spent / limit) * 100)}% of budget`,
      body: spent >= limit ? `${fmt(spent - limit)} over the ${fmt(limit)} limit.` : `${fmt(limit - spent)} left of ${fmt(limit)}.`,
    })
  }

  // Categories up more than 20%
  const cur = spendByCategory(txs, catMap)
  const prv = spendByCategory(inPeriod(all, prev), catMap)
  const ups = [...cur.entries()]
    .map(([id, v]) => ({ id, v, p: prv.get(id)?.amount ?? 0 }))
    .filter((r) => r.p > 0 && r.v.amount > r.p * 1.2)
    .sort((a, b) => b.v.amount - b.p - (a.v.amount - a.p))
  for (const r of ups) {
    tips.push({
      id: `up-${r.id}`, tone: 'warn',
      title: `${catMap.get(r.id)?.name} is up ${fmtPct(((r.v.amount - r.p) / r.p) * 100)}`,
      body: `${fmt(r.v.amount - r.p)} more than the previous period, across ${r.v.count} ${r.v.count === 1 ? 'entry' : 'entries'}.`,
    })
  }

  // Food delivery
  const foodIds = new Set([...catMap.values()].filter((c) => c.kind === 'expense' && FOOD_RE.test(c.name)).map((c) => c.id))
  const food = txs.filter((t) => t.type === 'expense' && t.category_id && foodIds.has(t.category_id))
  if (food.length > 0) {
    const total = food.reduce((s, t) => s + t.amount, 0)
    tips.push({
      id: 'food', tone: 'info', title: `${food.length} food delivery ${food.length === 1 ? 'order' : 'orders'}`,
      body: `Average order ${fmt(total / food.length)}, ${fmt(total)} in total. Cooking at home even a few times a week adds up.`,
    })
  }

  // Weekend vs weekday
  const today = parseISO(todayISO())
  const end = period.end < today ? period.end : today
  let wkDays = 0
  let wdDays = 0
  for (let d = period.start; d <= end; d = addDays(d, 1)) {
    const dow = d.getDay()
    if (dow === 0 || dow === 6) wkDays++
    else wdDays++
  }
  let wkSpend = 0
  let wdSpend = 0
  for (const t of txs) {
    if (t.type !== 'expense' || !t.category_id || catMap.get(t.category_id)?.kind !== 'expense') continue
    const dow = parseISO(t.date).getDay()
    if (dow === 0 || dow === 6) wkSpend += t.amount
    else wdSpend += t.amount
  }
  if (wkDays > 0 && wdDays > 0 && wdSpend > 0) {
    const wk = wkSpend / wkDays
    const wd = wdSpend / wdDays
    const ratio = wk / wd
    tips.push({
      id: 'weekend', tone: ratio > 1.5 ? 'warn' : 'info',
      title: `Weekends cost ${ratio.toFixed(1)}x a weekday`,
      body: `You spend about ${fmt(wk)} a day on weekends against ${fmt(wd)} on weekdays.`,
    })
  }

  // Variable income with no investment within 7 days
  const since = iso(addDays(today, -45))
  for (const t of all) {
    if (t.type !== 'credit' || t.date < since || !t.income_source_id) continue
    const src = sources.find((s) => s.id === t.income_source_id)
    if (!src?.is_variable) continue
    const limit = iso(addDays(parseISO(t.date), 7))
    const invested = all.some((x) => x.type === 'expense' && x.date >= t.date && x.date <= limit && x.category_id && catMap.get(x.category_id)?.kind === 'investment')
    if (!invested) {
      tips.push({
        id: `var-${t.id}`, tone: 'warn', title: `Invest your ${src.name.toLowerCase()}`,
        body: `${fmt(t.amount)} arrived on ${t.date} with no investment entry within 7 days. Put at least half of it to work.`,
      })
    }
  }

  // Caps on top discretionary categories, scaled to a month
  const scale = period.gran === 'week' ? 30 / 7 : period.gran === 'quarter' ? 1 / 3 : 1
  const disc = [...cur.entries()]
    .filter(([id]) => !ESSENTIAL_RE.test(catMap.get(id)?.name ?? ''))
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 2)
  for (const [id, v] of disc) {
    const monthly = v.amount * scale
    const cap = Math.max(500, Math.round((monthly * 0.85) / 500) * 500)
    const save = monthly - cap
    if (save >= 500) {
      tips.push({
        id: `cap-${id}`, tone: 'info', title: `Cap ${catMap.get(id)?.name} at ${fmt(cap)}`,
        body: `You're on track for about ${fmt(monthly)} a month. A cap saves ${fmt(save)} a month.`,
      })
    }
  }

  return { savingsRate, target, kept: sum.kept, income: sum.income, tips }
}
