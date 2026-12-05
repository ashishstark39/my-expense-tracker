import { IconCloudOff } from '@tabler/icons-react'
import { useData } from '../data'

export function SyncBanner() {
  const { offline, pendingIds, syncError, flush } = useData()
  const n = pendingIds.size
  if (!offline && n === 0 && !syncError) return null
  const text = syncError
    ? `Couldn't sync ${n} ${n === 1 ? 'entry' : 'entries'}: ${syncError}`
    : n > 0
      ? `${n} ${n === 1 ? 'entry' : 'entries'} waiting to sync${offline ? '. You are offline.' : '.'}`
      : "You're offline. Showing the last saved data."
  return (
    <div className="banner" role="status">
      <IconCloudOff size={18} />
      <span>{text}</span>
      {n > 0 && <button onClick={() => void flush()}>Retry</button>}
    </div>
  )
}
