import { IconPhoto } from '@tabler/icons-react'
import { useData } from '../data'
import { fmtDate, fmtExact } from '../lib/format'
import { iconFor } from '../lib/icons'
import type { Transaction } from '../types'

export function TxRow({ tx, onClick, pct }: { tx: Transaction; onClick: () => void; pct?: number }) {
  const { catMap, srcMap, personMap, pendingIds } = useData()
  const isCredit = tx.type === 'credit'
  const cat = tx.category_id ? catMap.get(tx.category_id) : undefined
  const src = tx.income_source_id ? srcMap.get(tx.income_source_id) : undefined
  const title = isCredit ? src?.name ?? 'Credit' : cat?.name ?? 'Expense'
  const color = isCredit ? '#0F6E56' : cat?.color ?? '#888780'
  const Icon = isCredit ? iconFor('trending-up') : iconFor(cat?.icon ?? 'tag')
  const who = tx.paid_by_person_id ? personMap.get(tx.paid_by_person_id)?.name ?? 'Not set' : isCredit ? (src?.person_id ? personMap.get(src.person_id)?.name : null) : 'Not set'
  const head = tx.note?.trim() || title
  const sub = [tx.note?.trim() ? title : null, fmtDate(tx.date), who, pendingIds.has(tx.id) ? 'Not synced yet' : null].filter(Boolean).join(' · ')
  return (
    <button className="tx" onClick={onClick}>
      <span className="tx-ico" style={{ background: color }}><Icon size={18} stroke={1.75} color="#fff" /></span>
      <span className="tx-main">
        <span className="tx-title">{head}{tx.photo_path && <IconPhoto size={14} className="tx-photo" aria-label="Has photo" />}</span>
        <span className="tx-sub">{sub}</span>
      </span>
      {pct === undefined ? (
        <span className={isCredit ? 'tx-amt credit' : 'tx-amt'}>{isCredit ? '+' : ''}{fmtExact(tx.amount)}</span>
      ) : (
        <span className="tx-end">
          <span className={isCredit ? 'tx-amt credit' : 'tx-amt'}>{isCredit ? '+' : ''}{fmtExact(tx.amount)}</span>
          <span className="tx-pct">{pct < 1 ? '<1' : Math.round(pct)}% of spent</span>
        </span>
      )}
    </button>
  )
}
