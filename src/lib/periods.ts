import type { Granularity, Household } from '../types'
import { monthName } from './format'

export interface Period {
  gran: Granularity
  start: Date
  end: Date
  startISO: string
  endISO: string
  label: string
  short: string
}

type Cfg = Pick<Household, 'week_start' | 'quarter_mode'>

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const todayISO = () => iso(new Date())

const dm = (d: Date) => `${d.getDate()} ${monthName(d.getMonth())}`

export function periodFor(gran: Granularity, date: Date, cfg: Cfg): Period {
  let start: Date
  let end: Date
  let label: string
  let short: string
  const y = date.getFullYear()
  const m = date.getMonth()
  if (gran === 'week') {
    const dow = date.getDay()
    const offset = cfg.week_start === 'monday' ? (dow + 6) % 7 : dow
    start = addDays(date, -offset)
    end = addDays(start, 6)
    label = `${dm(start)} – ${dm(end)}`
    short = dm(start)
  } else if (gran === 'month') {
    start = new Date(y, m, 1)
    end = new Date(y, m + 1, 0)
    label = `${monthName(m)} ${y}`
    short = monthName(m)
  } else {
    const qi = Math.floor(m / 3)
    start = new Date(y, qi * 3, 1)
    end = new Date(y, qi * 3 + 3, 0)
    if (cfg.quarter_mode === 'indian_fy') {
      const fy = m >= 3 ? y : y - 1
      const fq = ((qi + 3) % 4) + 1
      label = `Q${fq} FY${String(fy).slice(2)}-${String(fy + 1).slice(2)}`
      short = `Q${fq} FY${String(fy + 1).slice(2)}`
    } else {
      label = `Q${qi + 1} ${y}`
      short = `Q${qi + 1} ${String(y).slice(2)}`
    }
  }
  return { gran, start, end, startISO: iso(start), endISO: iso(end), label, short }
}

export const prevPeriod = (p: Period, cfg: Cfg) => periodFor(p.gran, addDays(p.start, -1), cfg)
export const nextPeriod = (p: Period, cfg: Cfg) => periodFor(p.gran, addDays(p.end, 1), cfg)

export function lastN(gran: Granularity, date: Date, n: number, cfg: Cfg): Period[] {
  const out: Period[] = []
  let p = periodFor(gran, date, cfg)
  for (let i = 0; i < n; i++) {
    out.unshift(p)
    p = prevPeriod(p, cfg)
  }
  return out
}
