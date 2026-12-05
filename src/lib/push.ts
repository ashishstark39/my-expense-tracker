import { supabase } from '../supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function toKey(b64: string): Uint8Array {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

export async function getSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

// Save this phone's subscription for the signed-in user (also repairs a missing row).
export async function saveSubscription(householdId: string, sub: PushSubscription): Promise<string | null> {
  const json = sub.toJSON()
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ household_id: householdId, endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth }, { onConflict: 'endpoint' })
  return error ? error.message : null
}

// Returns an error message, or null on success.
export async function enablePush(householdId: string): Promise<string | null> {
  if (!VAPID_PUBLIC_KEY) return 'Push is not configured in this build.'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'Notifications are blocked. Allow them in iPhone Settings, Notifications, Expenses.'
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC_KEY) as BufferSource }))
  return saveSubscription(householdId, sub)
}

export async function disablePush(): Promise<void> {
  const sub = await getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function sendTestPush(): Promise<string | null> {
  const sub = await getSubscription()
  if (!sub) return 'This phone is not subscribed yet. Tap Turn on notifications.'
  const { error } = await supabase.functions.invoke('send-push', { body: { type: 'test', delay: 10, endpoint: sub.endpoint } })
  if (!error) return null
  try {
    const body = await (error as unknown as { context: Response }).context.json()
    return body.error ?? error.message
  } catch {
    return error.message
  }
}
