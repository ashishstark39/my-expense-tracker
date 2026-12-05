import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { Category, Household, IncomeSource, Person, Transaction } from './types'

interface DataState {
  household: Household
  people: Person[]
  categories: Category[]
  incomeSources: IncomeSource[]
  transactions: Transaction[]
  catMap: Map<string, Category>
  personMap: Map<string, Person>
  srcMap: Map<string, IncomeSource>
  reload: () => Promise<void>
}

const Ctx = createContext<DataState | null>(null)

export function useData(): DataState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useData outside DataProvider')
  return v
}

async function fetchAllTransactions(householdId: string): Promise<Transaction[]> {
  const pageSize = 1000
  const rows: Transaction[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('household_id', householdId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...(data as Transaction[]).map((t) => ({ ...t, amount: Number(t.amount) })))
    if (!data || data.length < pageSize) break
  }
  return rows
}

interface Loaded {
  household: Household
  people: Person[]
  categories: Category[]
  incomeSources: IncomeSource[]
  transactions: Transaction[]
}

async function loadAll(): Promise<Loaded | null> {
  const { data: member, error: mErr } = await supabase
    .from('household_members')
    .select('household_id')
    .limit(1)
    .maybeSingle()
  if (mErr) throw mErr
  if (!member) return null
  const hid = member.household_id as string
  const [h, p, c, s, t] = await Promise.all([
    supabase.from('households').select('*').eq('id', hid).single(),
    supabase.from('people').select('*').eq('household_id', hid).order('sort_order'),
    supabase.from('categories').select('*').eq('household_id', hid).order('sort_order'),
    supabase.from('income_sources').select('*').eq('household_id', hid).order('name'),
    fetchAllTransactions(hid),
  ])
  for (const r of [h, p, c, s]) if (r.error) throw r.error
  return {
    household: h.data as Household,
    people: p.data as Person[],
    categories: c.data as Category[],
    incomeSources: s.data as IncomeSource[],
    transactions: t,
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setLoaded(await loadAll())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const value = useMemo<DataState | null>(() => {
    if (!loaded) return null
    return {
      ...loaded,
      catMap: new Map(loaded.categories.map((c) => [c.id, c])),
      personMap: new Map(loaded.people.map((p) => [p.id, p])),
      srcMap: new Map(loaded.incomeSources.map((s) => [s.id, s])),
      reload,
    }
  }, [loaded, reload])

  if (error) {
    return (
      <div className="center-msg">
        <p>Couldn't load your data.</p>
        <p className="muted small">{error}</p>
        <button className="btn" onClick={() => void reload()}>Try again</button>
        <button className="btn ghost" onClick={() => void supabase.auth.signOut()}>Log out</button>
      </div>
    )
  }
  if (loaded === undefined) return <div className="center-msg muted">Loading…</div>
  if (loaded === null || !value) {
    return (
      <div className="center-msg">
        <p>No household found for this account.</p>
        <p className="muted small">Run the seed script in Supabase, then reload.</p>
        <button className="btn ghost" onClick={() => void supabase.auth.signOut()}>Log out</button>
      </div>
    )
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
