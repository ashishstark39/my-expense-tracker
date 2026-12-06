import { NavLink } from 'react-router-dom'
import { haptic } from '../lib/haptic'
import { IconBulb, IconChartBar, IconHome, IconPlus } from '@tabler/icons-react'

const TABS = [
  { to: '/', label: 'Home', Icon: IconHome },
  { to: '/add', label: 'Add', Icon: IconPlus },
  { to: '/trends', label: 'Trends', Icon: IconChartBar },
  { to: '/tips', label: 'Tips', Icon: IconBulb },
]

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end onClick={haptic} className={({ isActive }) => (isActive ? 'on' : '')}>
          <Icon size={24} stroke={1.75} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
