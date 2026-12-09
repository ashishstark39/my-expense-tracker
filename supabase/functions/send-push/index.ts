// Sends web push notifications. Called by database triggers and pg_cron (x-push-secret)
// and by the app itself for a test (signed-in user's token).
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
const SECRET = Deno.env.get('PUSH_SECRET')!

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-secret',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const istNow = () => new Date(Date.now() + 5.5 * 3600 * 1000)
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

interface Sub { endpoint: string; p256dh: string; auth: string; user_id: string; household_id: string }
interface Msg { title: string; body: string; tag?: string }

interface SendResult { ok: boolean; status?: number; message?: string }

async function send(subs: Sub[], msg: Msg): Promise<SendResult[]> {
  return await Promise.all(
    subs.map(async (s): Promise<SendResult> => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3600 })
        return { ok: true }
      } catch (e) {
        const err = e as { statusCode?: number; body?: string; message?: string }
        console.error('push failed', err.statusCode, err.body ?? err.message)
        if (err.statusCode === 404 || err.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        return { ok: false, status: err.statusCode, message: String(err.body ?? err.message ?? e).slice(0, 200) }
      }
    }),
  )
}

async function subsFor(householdId: string, excludeUser?: string | null): Promise<Sub[]> {
  const { data } = await db.from('push_subscriptions').select('*').eq('household_id', householdId)
  return ((data ?? []) as Sub[]).filter((s) => !excludeUser || s.user_id !== excludeUser)
}

async function onTransaction(id: string) {
  const { data: tx } = await db.from('transactions').select('*').eq('id', id).maybeSingle()
  if (!tx) return
  const [cat, src, person] = await Promise.all([
    tx.category_id ? db.from('categories').select('name,kind').eq('id', tx.category_id).maybeSingle() : null,
    tx.income_source_id ? db.from('income_sources').select('name').eq('id', tx.income_source_id).maybeSingle() : null,
    tx.paid_by_person_id ? db.from('people').select('name').eq('id', tx.paid_by_person_id).maybeSingle() : null,
  ])
  const amount = Number(tx.amount)

  // Tell the other person about the new entry.
  const others = await subsFor(tx.household_id, tx.created_by)
  if (tx.type === 'credit') {
    await send(others, { title: `${inr(amount)} received`, body: [src?.data?.name, tx.note].filter(Boolean).join(' · '), tag: `tx-${id}` })
  } else {
    await send(others, {
      title: `${inr(amount)} · ${cat?.data?.name ?? 'Expense'}`,
      body: [person?.data?.name ?? 'Shared', tx.note].filter(Boolean).join(' · '),
      tag: `tx-${id}`,
    })
  }

  // Budget alerts go to both phones, only when this entry crosses 80% or 100%.
  if (tx.type !== 'expense' || !tx.category_id || cat?.data?.kind !== 'expense') return
  const { data: budget } = await db.from('budgets').select('monthly_amount').eq('category_id', tx.category_id).maybeSingle()
  if (!budget) return
  const limit = Number(budget.monthly_amount)
  const monthStart = `${String(tx.date).slice(0, 7)}-01`
  const nextMonth = new Date(`${monthStart}T00:00:00Z`)
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
  const { data: rows } = await db
    .from('transactions').select('amount')
    .eq('category_id', tx.category_id).eq('type', 'expense')
    .gte('date', monthStart).lt('date', nextMonth.toISOString().slice(0, 10))
  const total = (rows ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const before = total - amount
  const name = cat?.data?.name
  const all = await subsFor(tx.household_id)
  if (before < limit && total >= limit) {
    await send(all, { title: `${name} is over budget`, body: `${inr(total)} of ${inr(limit)} this month`, tag: `budget-${tx.category_id}` })
  } else if (before < limit * 0.8 && total >= limit * 0.8) {
    await send(all, { title: `${name} is at 80% of budget`, body: `${inr(total)} of ${inr(limit)} this month`, tag: `budget-${tx.category_id}` })
  }
}

// Tell the other person when an entry is deleted. `tx` is the deleted row.
async function onDeleted(actor: string | null, tx: Record<string, unknown>) {
  const [cat, src, person] = await Promise.all([
    tx.category_id ? db.from('categories').select('name').eq('id', tx.category_id as string).maybeSingle() : null,
    tx.income_source_id ? db.from('income_sources').select('name').eq('id', tx.income_source_id as string).maybeSingle() : null,
    tx.paid_by_person_id ? db.from('people').select('name').eq('id', tx.paid_by_person_id as string).maybeSingle() : null,
  ])
  const others = await subsFor(String(tx.household_id), actor)
  await send(others, {
    title: `${inr(Number(tx.amount))} entry deleted`,
    body: [tx.type === 'credit' ? src?.data?.name : cat?.data?.name, person?.data?.name, tx.note as string | null].filter(Boolean).join(' · '),
    tag: `del-${tx.id}`,
  })
}

async function households(): Promise<string[]> {
  const { data } = await db.from('push_subscriptions').select('household_id')
  return [...new Set((data ?? []).map((r) => r.household_id as string))]
}

const REMINDERS = {
  noon: { title: 'Any spends so far?', body: 'Add what you have spent so far. It takes a few seconds.', tag: 'daily-noon' },
  afternoon: { title: 'Log your spends', body: 'Add any spends since morning. It takes a few seconds.', tag: 'daily-afternoon' },
  evening: { title: 'Log today\'s spends', body: 'Add today\'s spends before you forget. It takes a few seconds.', tag: 'daily' },
} as const

// 12 pm, 3 pm and 9 pm IST: always remind everyone, whatever they have logged.
async function reminder(slot: keyof typeof REMINDERS) {
  for (const hid of await households()) await send(await subsFor(hid), REMINDERS[slot])
}

// 10 am IST: salary day reminders and incentive-to-invest nudges.
async function morning() {
  const now = istNow()
  const today = now.toISOString().slice(0, 10)
  const day = now.getUTCDate()
  const monthStart = `${today.slice(0, 7)}-01`
  for (const hid of await households()) {
    const subs = await subsFor(hid)
    const { data: sources } = await db.from('income_sources').select('*').eq('household_id', hid)
    for (const s of sources ?? []) {
      if (s.expected_day === day) {
        const { count } = await db.from('transactions').select('id', { count: 'exact', head: true })
          .eq('income_source_id', s.id).gte('date', monthStart)
        if (!count) await send(subs, { title: `${s.name} is expected today`, body: 'Log it once it arrives.', tag: `salary-${s.id}` })
      }
      if (s.is_variable) {
        const sevenAgo = addDays(today, -7)
        const { data: credits } = await db.from('transactions').select('id,amount,date').eq('income_source_id', s.id).eq('date', sevenAgo)
        for (const c of credits ?? []) {
          const { data: inv } = await db.from('transactions').select('id,categories!inner(kind)')
            .eq('household_id', hid).eq('type', 'expense').gte('date', c.date).lte('date', today).eq('categories.kind', 'investment').limit(1)
          if (!inv?.length) {
            await send(subs, { title: `Invest your ${String(s.name).toLowerCase()}`, body: `${inr(Number(c.amount))} arrived 7 days ago and none of it is invested yet.`, tag: `invest-${c.id}` })
          }
        }
      }
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const body = await req.json().catch(() => ({}))
    const trusted = req.headers.get('x-push-secret') === SECRET

    if (body.type === 'test') {
      const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
      const { data } = await db.auth.getUser(token)
      if (!data.user) return json({ error: 'Not signed in' }, 401)
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint : null
      let q = db.from('push_subscriptions').select('*').eq('user_id', data.user.id)
      if (endpoint) q = q.eq('endpoint', endpoint)
      const { data: subs, error: qErr } = await q
      if (qErr) return json({ error: `Database error: ${qErr.message}` }, 500)
      if (!subs?.length) {
        const { count } = await db.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', data.user.id)
        return json({ error: `This phone has no saved subscription (your account has ${count ?? 0} saved, endpoint ${endpoint ? 'sent' : 'missing'}).` }, 400)
      }
      const msg = { title: 'Notifications are on', body: 'You will get alerts like this one.', tag: 'test' }
      // iPhone hides notifications while the app is open, so allow a delay to lock the phone first.
      const delay = Math.min(Math.max(Number(body.delay) || 0, 0), 60)
      if (delay > 0) {
        EdgeRuntime.waitUntil(new Promise((r) => setTimeout(r, delay * 1000)).then(() => send(subs as Sub[], msg)))
        return json({ ok: true, scheduled: delay })
      }
      const results = await send(subs as Sub[], msg)
      const failed = results.find((r) => !r.ok)
      if (failed) return json({ error: `Push service refused it (${failed.status ?? 'no status'}): ${failed.message}` }, 502)
      return json({ ok: true, sent: results.length })
    }

    if (!trusted) return json({ error: 'Unauthorized' }, 401)
    if (body.type === 'tx' && body.id) await onTransaction(String(body.id))
    else if (body.type === 'tx_deleted' && body.tx) await onDeleted(body.actor ?? null, body.tx)
    else if (body.type === 'noon' || body.type === 'afternoon' || body.type === 'evening') await reminder(body.type)
    else if (body.type === 'morning') await morning()
    else return json({ error: 'Unknown type' }, 400)
    return json({ ok: true })
  } catch (e) {
    console.error(e)
    return json({ error: (e as Error).message }, 500)
  }
})
