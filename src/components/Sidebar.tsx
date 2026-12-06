import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { IconSettings, IconX } from '@tabler/icons-react'
import { haptic } from '../lib/haptic'
import { useData } from '../data'

export function Sidebar({ onClose }: { onClose: () => void }) {
  const { people, scope, setScope } = useData()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const views = [{ id: 'all', name: 'Combined', color: '#888780' }, ...people.map((p) => ({ id: p.id, name: p.name, color: p.color }))]

  return (
    <div className="drawer-back" onClick={onClose}>
      <nav className="drawer" aria-label="Views" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2>View</h2>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close menu"><IconX size={22} /></button>
        </div>
        <ul className="plain">
          {views.map((v) => (
            <li key={v.id}>
              <button className={`drawer-item ${scope === v.id ? 'on' : ''}`} aria-pressed={scope === v.id} onClick={() => { haptic(); setScope(v.id); onClose() }}>
                <span className="dot" style={{ background: v.color }} /> {v.name}
              </button>
            </li>
          ))}
        </ul>
        <p className="muted small">A person's view shows what they paid and the income from their sources. Budgets show in Combined only.</p>
        <Link to="/settings" className="drawer-item" onClick={onClose}><IconSettings size={20} /> Settings</Link>
      </nav>
    </div>
  )
}
