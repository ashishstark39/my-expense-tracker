import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconArrowDown, IconArrowLeft, IconArrowUp, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react'
import { supabase } from '../supabase'
import { useData } from '../data'
import { ICONS, iconFor } from '../lib/icons'
import { parseCsv, toCsv } from '../lib/csv'
import { disablePush, enablePush, getSubscription, pushSupported, saveSubscription, sendTestPush } from '../lib/push'
import { haptic } from '../lib/haptic'
import { getPref, setPref } from '../lib/store'
import { todayISO } from '../lib/periods'
import type { Category, CategoryKind, IncomeSource, Person } from '../types'

const COLORS = ['#534AB7', '#D4537E', '#D85A30', '#378ADD', '#888780', '#1D9E75', '#639922', '#BA7517', '#185FA5', '#A32D2D', '#0F6E56', '#7F77DD']
const CSV_HEAD = ['date', 'type', 'amount', 'category', 'income_source', 'paid_by', 'note']

type Err = { message: string } | null
type CatDraft = Partial<Category> & { budget?: string }

function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches" role="group" aria-label="Color">
      {COLORS.map((c) => (
        <button key={c} type="button" className={c === value ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c)} aria-label={c} />
      ))}
    </div>
  )
}

function Section({ title, children, onAdd }: { title: string; children: ReactNode; onAdd?: () => void }) {
  return (
    <section className="card">
      <div className="row-between">
        <h2>{title}</h2>
        {onAdd && <button className="icon-btn" onClick={onAdd} aria-label={`Add to ${title}`}><IconPlus size={22} /></button>}
      </div>
      {children}
    </section>
  )
}

function Row({ color, name, sub, onEdit, onUp, onDown, muted }: { color?: string; name: string; sub?: string; onEdit: () => void; onUp?: () => void; onDown?: () => void; muted?: boolean }) {
  return (
    <div className={`srow ${muted ? 'archived' : ''}`}>
      {color && <span className="dot" style={{ background: color }} />}
      <span className="srow-main"><span>{name}</span>{sub && <small className="muted">{sub}</small>}</span>
      {onUp && <button className="icon-btn" onClick={onUp} aria-label="Move up"><IconArrowUp size={18} /></button>}
      {onDown && <button className="icon-btn" onClick={onDown} aria-label="Move down"><IconArrowDown size={18} /></button>}
      <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${name}`}><IconPencil size={18} /></button>
    </div>
  )
}

export default function Settings() {
  const nav = useNavigate()
  const { household, people, categories, incomeSources, allTransactions: transactions, catMap, srcMap, personMap, budgetMap, reload } = useData()
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [editCat, setEditCat] = useState<CatDraft | null>(null)
  const [editPerson, setEditPerson] = useState<Partial<Person> | null>(null)
  const [editSrc, setEditSrc] = useState<Partial<IncomeSource> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [hideAmounts, setHideAmounts] = useState(() => getPref('et.hideAmounts') === '1')
  const [pushOn, setPushOn] = useState<boolean | null>(null)

  useEffect(() => {
    if (!pushSupported()) return
    getSubscription()
      .then((s) => {
        setPushOn(!!s)
        if (s) void saveSubscription(household.id, s)
      })
      .catch(() => setPushOn(false))
  }, [household.id])

  async function run(p: PromiseLike<{ error: Err }>): Promise<boolean> {
    setError(null)
    const { error } = await p
    if (error) {
      setError(error.message)
      return false
    }
    await reload()
    return true
  }

  async function swap<T extends { id: string; sort_order: number }>(table: 'people' | 'categories', list: T[], i: number, d: -1 | 1) {
    const a = list[i]
    const b = list[i + d]
    if (!b) return
    const orderA = a.sort_order === b.sort_order ? i + d : b.sort_order
    const orderB = a.sort_order === b.sort_order ? i : a.sort_order
    const ok = await run(supabase.from(table).update({ sort_order: orderA }).eq('id', a.id))
    if (ok) await run(supabase.from(table).update({ sort_order: orderB }).eq('id', b.id))
  }

  async function saveCat() {
    if (!editCat?.name?.trim()) return setError('Enter a name.')
    setError(null)
    const row = { name: editCat.name.trim(), kind: editCat.kind ?? 'expense', color: editCat.color ?? COLORS[0], icon: editCat.icon ?? 'tag', archived: editCat.archived ?? false }
    let id = editCat.id
    if (id) {
      const { error } = await supabase.from('categories').update(row).eq('id', id)
      if (error) return setError(error.message)
    } else {
      const sort_order = Math.max(-1, ...categories.map((c) => c.sort_order)) + 1
      const { data, error } = await supabase.from('categories').insert({ ...row, household_id: household.id, sort_order }).select('id').single()
      if (error) return setError(error.message)
      id = data.id as string
    }
    const amount = Number(editCat.budget)
    const b = row.kind === 'expense' && amount > 0
      ? await supabase.from('budgets').upsert({ household_id: household.id, category_id: id, monthly_amount: amount }, { onConflict: 'category_id' })
      : await supabase.from('budgets').delete().eq('category_id', id)
    if (b.error) return setError(b.error.message)
    await reload()
    setEditCat(null)
  }

  async function deleteCat() {
    if (!editCat?.id) return
    const used = transactions.filter((t) => t.category_id === editCat.id).length
    if (used > 0) return setError(`${editCat.name} has ${used} ${used === 1 ? 'entry' : 'entries'}, so it can't be deleted. Tick Archived instead to hide it.`)
    if (!window.confirm(`Delete category ${editCat.name}?`)) return
    await supabase.from('budgets').delete().eq('category_id', editCat.id)
    if (await run(supabase.from('categories').delete().eq('id', editCat.id))) setEditCat(null)
  }

  async function savePerson() {
    if (!editPerson?.name?.trim()) return setError('Enter a name.')
    const row = { name: editPerson.name.trim(), color: editPerson.color ?? COLORS[0] }
    const ok = editPerson.id
      ? await run(supabase.from('people').update(row).eq('id', editPerson.id))
      : await run(supabase.from('people').insert({ ...row, household_id: household.id, sort_order: Math.max(-1, ...people.map((p) => p.sort_order)) + 1 }))
    if (ok) setEditPerson(null)
  }

  async function saveSrc() {
    if (!editSrc?.name?.trim()) return setError('Enter a name.')
    const day = editSrc.expected_day ? Math.min(31, Math.max(1, Number(editSrc.expected_day))) : null
    const row = { name: editSrc.name.trim(), person_id: editSrc.person_id || null, expected_day: day, is_variable: editSrc.is_variable ?? false }
    const ok = editSrc.id
      ? await run(supabase.from('income_sources').update(row).eq('id', editSrc.id))
      : await run(supabase.from('income_sources').insert({ ...row, household_id: household.id }))
    if (ok) setEditSrc(null)
  }

  async function turnOnPush() {
    setError(null)
    setInfo(null)
    const err = await enablePush(household.id)
    if (err) return setError(err)
    setPushOn(true)
    setInfo('Notifications are on for this phone.')
  }

  async function turnOffPush() {
    await disablePush()
    setPushOn(false)
    setInfo('Notifications are off for this phone.')
  }

  async function testPush() {
    setError(null)
    setInfo(null)
    const err = await sendTestPush()
    if (err) return setError(`Couldn't send the test: ${err}`)
    setInfo('Test scheduled. Lock your phone now. It arrives in about 10 seconds.')
  }

  function exportCsv() {
    const rows = transactions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => [
        t.date,
        t.type,
        String(t.amount),
        t.category_id ? catMap.get(t.category_id)?.name ?? '' : '',
        t.income_source_id ? srcMap.get(t.income_source_id)?.name ?? '' : '',
        t.paid_by_person_id ? personMap.get(t.paid_by_person_id)?.name ?? '' : '',
        t.note ?? '',
      ])
    const blob = new Blob([toCsv([CSV_HEAD, ...rows])], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `expenses-${todayISO()}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setInfo(`Exported ${rows.length} entries.`)
  }

  async function importCsv(file: File) {
    setError(null)
    setInfo(null)
    const rows = parseCsv(await file.text())
    const head = rows[0]?.map((h) => h.trim().toLowerCase())
    if (!head || CSV_HEAD.some((h, i) => head[i] !== h)) return setError(`Unexpected header. Expected: ${CSV_HEAD.join(', ')}`)

    const cats = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]))
    const srcs = new Map(incomeSources.map((s) => [s.name.toLowerCase(), s.id]))
    const ppl = new Map(people.map((p) => [p.name.toLowerCase(), p.id]))
    const out: Record<string, unknown>[] = []
    let skipped = 0

    for (const r of rows.slice(1)) {
      const [date, type, amountStr, catName, srcName, paidName, note] = r.map((c) => c.trim())
      const amount = Number(amountStr)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (type !== 'expense' && type !== 'credit') || !(amount > 0)) {
        skipped++
        continue
      }
      let category_id: string | null = null
      let income_source_id: string | null = null
      if (type === 'expense') {
        if (!catName) { skipped++; continue }
        category_id = cats.get(catName.toLowerCase()) ?? null
        if (!category_id) {
          const { data, error } = await supabase.from('categories').insert({ household_id: household.id, name: catName, kind: 'expense', color: '#888780', icon: 'tag', sort_order: 99 }).select('id').single()
          if (error) return setError(error.message)
          category_id = data.id as string
          cats.set(catName.toLowerCase(), category_id)
        }
      } else {
        if (!srcName) { skipped++; continue }
        income_source_id = srcs.get(srcName.toLowerCase()) ?? null
        if (!income_source_id) {
          const { data, error } = await supabase.from('income_sources').insert({ household_id: household.id, name: srcName }).select('id').single()
          if (error) return setError(error.message)
          income_source_id = data.id as string
          srcs.set(srcName.toLowerCase(), income_source_id)
        }
      }
      out.push({
        household_id: household.id, type, amount, date, category_id, income_source_id,
        paid_by_person_id: paidName ? ppl.get(paidName.toLowerCase()) ?? null : null,
        note: note || null,
      })
    }
    for (let i = 0; i < out.length; i += 200) {
      const { error } = await supabase.from('transactions').insert(out.slice(i, i + 200))
      if (error) return setError(`Imported ${i} of ${out.length}. ${error.message}`)
    }
    await reload()
    setInfo(`Imported ${out.length} entries${skipped ? `, skipped ${skipped} invalid rows` : ''}.`)
  }

  const sortedCats = categories.slice().sort((a, b) => a.sort_order - b.sort_order)

  return (
    <div className="page">
      <header className="page-head">
        <button className="icon-btn" onClick={() => nav(-1)} aria-label="Back"><IconArrowLeft size={24} /></button>
        <h1>Settings</h1>
        <span style={{ width: 44 }} />
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {info && <p className="pos" role="status">{info}</p>}

      <Section title="General">
        <div className="form">
          <label className="field"><span>Savings target (% of income)</span>
            <input type="number" inputMode="decimal" min={0} max={100} defaultValue={household.savings_target_pct}
              onBlur={(e) => { const v = Math.min(100, Math.max(0, Number(e.target.value))); if (v !== Number(household.savings_target_pct)) void run(supabase.from('households').update({ savings_target_pct: v }).eq('id', household.id)) }} />
          </label>
          <label className="field"><span>Week starts on</span>
            <select value={household.week_start} onChange={(e) => void run(supabase.from('households').update({ week_start: e.target.value }).eq('id', household.id))}>
              <option value="monday">Monday</option><option value="sunday">Sunday</option>
            </select>
          </label>
          <label className="field"><span>Quarters</span>
            <select value={household.quarter_mode} onChange={(e) => void run(supabase.from('households').update({ quarter_mode: e.target.value }).eq('id', household.id))}>
              <option value="calendar">Calendar (Jan–Dec)</option><option value="indian_fy">Indian FY (Apr–Mar)</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={hideAmounts} onChange={(e) => { setHideAmounts(e.target.checked); setPref('et.hideAmounts', e.target.checked ? '1' : null) }} /> Hide amounts on Home tiles (tap the eye to reveal). Applies to this phone only.</label>
          <button className="btn ghost" type="button" onClick={() => { haptic(); setInfo(typeof navigator.vibrate === 'function' ? 'Sent a vibration (Vibration API).' : 'Sent a haptic tap (iOS switch). If you felt nothing, check Settings, Sounds & Haptics, System Haptics.') }}>Test vibration</button>
        </div>
      </Section>

      <Section title="People" onAdd={() => setEditPerson({ color: COLORS[0] })}>
        {people.map((p, i) => (
          <Row key={p.id} color={p.color} name={p.name} onEdit={() => setEditPerson(p)} onUp={i > 0 ? () => void swap('people', people, i, -1) : undefined} onDown={i < people.length - 1 ? () => void swap('people', people, i, 1) : undefined} />
        ))}
        {editPerson && (
          <div className="editor">
            <label className="field"><span>Name</span><input value={editPerson.name ?? ''} onChange={(e) => setEditPerson({ ...editPerson, name: e.target.value })} /></label>
            <Swatches value={editPerson.color ?? COLORS[0]} onChange={(color) => setEditPerson({ ...editPerson, color })} />
            <div className="btn-row"><button className="btn ghost" onClick={() => setEditPerson(null)}>Cancel</button><button className="btn primary" onClick={() => void savePerson()}>Save</button></div>
          </div>
        )}
      </Section>

      <Section title="Categories" onAdd={() => setEditCat({ kind: 'expense', color: COLORS[0], icon: 'tag' })}>
        {sortedCats.map((c, i) => (
          <Row key={c.id} color={c.color} name={c.name} sub={c.kind === 'expense' ? (budgetMap.has(c.id) ? `budget ${budgetMap.get(c.id)?.toLocaleString('en-IN')} a month` : undefined) : c.kind} muted={c.archived} onEdit={() => setEditCat({ ...c, budget: budgetMap.get(c.id)?.toString() ?? '' })} onUp={i > 0 ? () => void swap('categories', sortedCats, i, -1) : undefined} onDown={i < sortedCats.length - 1 ? () => void swap('categories', sortedCats, i, 1) : undefined} />
        ))}
        {editCat && (
          <div className="editor">
            <label className="field"><span>Name</span><input value={editCat.name ?? ''} onChange={(e) => setEditCat({ ...editCat, name: e.target.value })} /></label>
            <label className="field"><span>Type</span>
              <select value={editCat.kind ?? 'expense'} onChange={(e) => setEditCat({ ...editCat, kind: e.target.value as CategoryKind })}>
                <option value="expense">Spending</option><option value="investment">Investment</option><option value="savings">Savings</option>
              </select>
            </label>
            {(editCat.kind ?? 'expense') === 'expense' && (
              <label className="field"><span>Monthly budget in ₹ (optional, leave empty for none)</span>
                <input type="number" inputMode="decimal" min={0} value={editCat.budget ?? ''} onChange={(e) => setEditCat({ ...editCat, budget: e.target.value })} />
              </label>
            )}
            <Swatches value={editCat.color ?? COLORS[0]} onChange={(color) => setEditCat({ ...editCat, color })} />
            <div className="icon-grid" role="group" aria-label="Icon">
              {Object.keys(ICONS).map((k) => { const I = iconFor(k); return <button key={k} type="button" className={editCat.icon === k ? 'on' : ''} onClick={() => setEditCat({ ...editCat, icon: k })} aria-label={k}><I size={20} /></button> })}
            </div>
            {editCat.id && (
              <label className="check"><input type="checkbox" checked={editCat.archived ?? false} onChange={(e) => setEditCat({ ...editCat, archived: e.target.checked })} /> Archived (hidden from Add, history kept)</label>
            )}
            <div className="btn-row">{editCat.id && <button className="btn ghost danger" onClick={() => void deleteCat()}><IconTrash size={18} /> Delete</button>}<button className="btn ghost" onClick={() => setEditCat(null)}>Cancel</button><button className="btn primary" onClick={() => void saveCat()}>Save</button></div>
          </div>
        )}
      </Section>

      <Section title="Income sources" onAdd={() => setEditSrc({ is_variable: false })}>
        {incomeSources.map((s) => (
          <Row key={s.id} name={s.name} sub={[s.person_id ? personMap.get(s.person_id)?.name : null, s.expected_day ? `day ${s.expected_day}` : null, s.is_variable ? 'variable' : null].filter(Boolean).join(' · ') || undefined} onEdit={() => setEditSrc(s)} />
        ))}
        {editSrc && (
          <div className="editor">
            <label className="field"><span>Name</span><input value={editSrc.name ?? ''} onChange={(e) => setEditSrc({ ...editSrc, name: e.target.value })} /></label>
            <label className="field"><span>Person</span>
              <select value={editSrc.person_id ?? ''} onChange={(e) => setEditSrc({ ...editSrc, person_id: e.target.value || null })}>
                <option value="">Nobody</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Expected day of month (optional)</span>
              <input type="number" inputMode="numeric" min={1} max={31} value={editSrc.expected_day ?? ''} onChange={(e) => setEditSrc({ ...editSrc, expected_day: e.target.value ? Number(e.target.value) : null })} />
            </label>
            <label className="check"><input type="checkbox" checked={editSrc.is_variable ?? false} onChange={(e) => setEditSrc({ ...editSrc, is_variable: e.target.checked })} /> Variable income (incentive, bonus)</label>
            <div className="btn-row"><button className="btn ghost" onClick={() => setEditSrc(null)}>Cancel</button><button className="btn primary" onClick={() => void saveSrc()}>Save</button></div>
          </div>
        )}
      </Section>

      <Section title="Notifications">
        {!pushSupported() ? (
          <p className="muted small">Notifications work in the installed app. On iPhone, open this from the Home Screen icon (iOS 16.4 or newer).</p>
        ) : (
          <>
            <p className="muted small">You'll get: your partner's new entries, budget alerts at 80% and 100%, a 9 pm reminder if nothing was logged today, salary day reminders, and a nudge to invest an incentive.</p>
            {pushOn ? (
              <div className="btn-row">
                <button className="btn" onClick={() => void testPush()}>Send test in 10 s</button>
                <button className="btn ghost" onClick={() => void turnOffPush()}>Turn off</button>
              </div>
            ) : (
              <button className="btn primary full" style={{ marginTop: 8 }} disabled={pushOn === null} onClick={() => void turnOnPush()}>Turn on notifications</button>
            )}
          </>
        )}
      </Section>

      <Section title="Data">
        <p className="muted small">Export a CSV backup, or import entries from one. Unknown categories and income sources are created.</p>
        <div className="btn-row">
          <button className="btn" onClick={exportCsv}>Export CSV</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import CSV</button>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f) }} />
      </Section>

      <button className="btn danger full" onClick={() => void supabase.auth.signOut()}>Log out</button>
    </div>
  )
}
