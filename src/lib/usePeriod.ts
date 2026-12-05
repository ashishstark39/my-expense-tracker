import { useMemo, useState } from 'react'
import { useData } from '../data'
import type { Granularity } from '../types'
import { addDays, nextPeriod, periodFor, prevPeriod, todayISO } from './periods'

export function usePeriod(initial: Granularity = 'month') {
  const { household } = useData()
  const [gran, setGran] = useState<Granularity>(initial)
  const [anchor, setAnchor] = useState(() => new Date())
  const cfg = useMemo(
    () => ({ week_start: household.week_start, quarter_mode: household.quarter_mode }),
    [household.week_start, household.quarter_mode],
  )
  const period = useMemo(() => periodFor(gran, anchor, cfg), [gran, anchor, cfg])
  return {
    gran,
    setGran,
    period,
    cfg,
    prev: () => setAnchor(addDays(prevPeriod(period, cfg).start, 0)),
    next: () => setAnchor(nextPeriod(period, cfg).start),
    canNext: period.endISO < todayISO(),
  }
}
