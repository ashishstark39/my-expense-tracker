import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { getPref, setPref } from './lib/store'
import type { Budget, Category, Household, IncomeSource, Person, Transaction, TxInput } from './types'

const QUEUE_KEY = 'et.queue'
const SNAP_KEY = 'et.snapshot'

interface Loaded {
  household: Household
  people: Person[]
  categories: Category[]
  incomeSources: IncomeSource[]
  budgets: Budget[]
  transactions: Transaction[]
}

type MutationResult = { error?: string; queued?: boolean }

interface DataState {
  household: Household
  people: Person[]
  categories: Category[]
  incomeSources: IncomeSource[]
  budgets: Budget[]
  transactions: Transaction[]
  allTransactions: Transaction[]
  scope: string
  setScope: (s: string) => void
  scoped: boolean
  catMap: Map<string, Category>
  personMap: Map<string, Person>
  srcMap: Map<string, IncomeSource>
  budgetMap: Map<string, number>
  pendingIds: Set<string>
  offline: boolean
  syncError: string | null
  reload: () => Promise<void>
  flush: () => Promise<void>
  addTx: (input: TxInput) => Promise<MutationResult>
  updateTx: (id: string, input: TxInput) => Promise<MutationResult>
  deleteTx: (id: string) => Promise<MutationResult>
}

const Ctx = createContext<DataState | null>(null)

export function useData(): DataState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useData outside DataProvider')
  return v
}

const errMsg = (e: unknown): string =>
  e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e)

const isNetworkError = (e: unknown): boolean =>
  !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch/i.test(errMsg(e))

function readJSON<T>(key: string, fallback: T): T {
  const raw = getPref(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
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

async function loadAll(): Promise<Loaded | null> {
  const { data: member, error: mErr } = await supabase.from('household_members').select('household_id').limit(1).maybeSingle()
  if (mErr) throw mErr
  if (!member) return null
  const hid = member.household_id as string
  const [h, p, c, s, b, t] = await Promise.all([
    supabase.from('households').select('*').eq('id', hid).single(),
    supabase.from('people').select('*').eq('household_id', hid).order('sort_order'),
    supabase.from('categories').select('*').eq('household_id', hid).order('sort_order'),
    supabase.from('income_sources').select('*').eq('household_id', hid).order('name'),
    supabase.from('budgets').select('*').eq('household_id', hid),
    fetchAllTransactions(hid),
  ])
  for (const r of [h, p, c, s, b]) if (r.error) throw r.error
  return {
    household: h.data as Household,
    people: p.data as Person[],
    categories: c.data as Category[],
    incomeSources: s.data as IncomeSource[],
    budgets: (b.data as Budget[]).map((x) => ({ ...x, monthly_amount: Number(x.monthly_amount) })),
    transactions: t,
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [scopeSel, setScopeSel] = useState<string | null>(null)
  const [queue, setQueue] = useState<TxInput[]>(() => readJSON<TxInput[]>(QUEUE_KEY, []))
  const queueRef = useRef(queue)
  const flushing = useRef(false)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null))
  }, [])

  const persistQueue = useCallback((q: TxInput[]) => {
    queueRef.current = q
    setQueue(q)
    setPref(QUEUE_KEY, JSON.stringify(q))
  }, [])

  const reload = useCallback(async () => {
    try {
      const l = await loadAll()
      setLoaded(l)
      setOffline(false)
      setError(null)
      if (l) setPref(SNAP_KEY, JSON.stringify(l))
    } catch (e) {
      if (isNetworkError(e)) {
        setOffline(true)
        const snap = readJSON<Loaded | null>(SNAP_KEY, null)
        setLoaded((cur) => (cur === undefined ? snap ?? undefined : cur))
        if (!snap) setError("You're offline and nothing is saved on this phone yet.")
      } else setError(errMsg(e))
    }
  }, [])

  const flush = useCallback(async () => {
    if (flushing.current || queueRef.current.length === 0 || !navigator.onLine) return
    flushing.current = true
    try {
      for (const item of [...queueRef.current]) {
        const { error } = await supabase.from('transactions').upsert(item, { onConflict: 'id', ignoreDuplicates: true })
        if (error) {
          if (!isNetworkError(error)) setSyncError(error.message)
          break
        }
        setSyncError(null)
        persistQueue(queueRef.current.filter((q) => q.id !== item.id))
      }
    } finally {
      flushing.current = false
    }
    await reload()
  }, [persistQueue, reload])

  useEffect(() => {
    void reload().then(flush)
  }, [reload, flush])

  // Keep both phones in step: refetch when the app comes back or the network returns.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      void flush().then(reload)
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [flush, reload])

  // Live updates from the other phone. Deletes cannot be filtered, so no filter is used.
  const hasData = !!loaded
  useEffect(() => {
    if (!hasData) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const bump = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void reload(), 400)
    }
    let ch = supabase.channel('household-sync')
    for (const table of ['transactions', 'categories', 'people', 'income_sources', 'budgets', 'households']) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, bump)
    }
    ch.subscribe()
    return () => {
      clearTimeout(timer)
      void supabase.removeChannel(ch)
    }
  }, [hasData, reload])

  const addTx = useCallback(async (input: TxInput): Promise<MutationResult> => {
    const row = { ...input, id: crypto.randomUUID() }
    if (navigator.onLine) {
      const { error } = await supabase.from('transactions').insert(row)
      if (!error) {
        await reload()
        return {}
      }
      if (!isNetworkError(error)) return { error: error.message }
    }
    persistQueue([...queueRef.current, row])
    return { queued: true }
  }, [persistQueue, reload])

  const updateTx = useCallback(async (id: string, input: TxInput): Promise<MutationResult> => {
    if (queueRef.current.some((q) => q.id === id)) {
      persistQueue(queueRef.current.map((q) => (q.id === id ? { ...input, id } : q)))
      return { queued: true }
    }
    const { error } = await supabase.from('transactions').update(input).eq('id', id)
    if (error) return { error: isNetworkError(error) ? "You're offline. Editing needs a connection." : error.message }
    await reload()
    return {}
  }, [persistQueue, reload])

  const deleteTx = useCallback(async (id: string): Promise<MutationResult> => {
    if (queueRef.current.some((q) => q.id === id)) {
      persistQueue(queueRef.current.filter((q) => q.id !== id))
      return {}
    }
    const photo = loaded?.transactions.find((t) => t.id === id)?.photo_path
    const { error } = await supabase.from('transactions').delete().eq('id', id)
    if (error) return { error: isNetworkError(error) ? "You're offline. Deleting needs a connection." : error.message }
    if (photo) void supabase.storage.from('receipts').remove([photo])
    await reload()
    return {}
  }, [persistQueue, reload, loaded])

  const value = useMemo<DataState | null>(() => {
    if (!loaded) return null
    const serverIds = new Set(loaded.transactions.map((t) => t.id))
    const waiting = queue.filter((q) => q.id && !serverIds.has(q.id))
    const pending = waiting.map((q) => ({ ...q, id: q.id as string, created_at: new Date().toISOString() }) as Transaction)
    const allTransactions = [...pending, ...loaded.transactions].sort((a, b) => b.date.localeCompare(a.date))
    const srcPerson = new Map(loaded.incomeSources.map((x) => [x.id, x.person_id]))
    const mine = loaded.people.find((p) => p.user_id && p.user_id === userId)?.id
    const scope = scopeSel ?? mine ?? 'all'
    // A person's view: expenses they paid, and credits from their income sources.
    const transactions = scope === 'all'
      ? allTransactions
      : allTransactions.filter((t) => (t.paid_by_person_id ? t.paid_by_person_id === scope : t.type === 'credit' && !!t.income_source_id && srcPerson.get(t.income_source_id) === scope))
    return {
      ...loaded,
      transactions,
      allTransactions,
      scope,
      setScope: setScopeSel,
      scoped: scope !== 'all',
      catMap: new Map(loaded.categories.map((c) => [c.id, c])),
      personMap: new Map(loaded.people.map((p) => [p.id, p])),
      srcMap: new Map(loaded.incomeSources.map((s) => [s.id, s])),
      budgetMap: new Map(loaded.budgets.map((b) => [b.category_id, b.monthly_amount])),
      pendingIds: new Set(waiting.map((q) => q.id as string)),
      offline,
      syncError,
      reload,
      flush,
      addTx,
      updateTx,
      deleteTx,
    }
  }, [loaded, userId, scopeSel, queue, offline, syncError, reload, flush, addTx, updateTx, deleteTx])

  if (error && !loaded) {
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
