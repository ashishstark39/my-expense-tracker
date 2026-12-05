import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'

interface Props {
  label: string
  onPrev: () => void
  onNext: () => void
  canNext: boolean
}

export function PeriodNav({ label, onPrev, onNext, canNext }: Props) {
  return (
    <div className="period-nav">
      <button className="icon-btn" onClick={onPrev} aria-label="Previous period"><IconChevronLeft size={22} /></button>
      <strong>{label}</strong>
      <button className="icon-btn" onClick={onNext} disabled={!canNext} aria-label="Next period"><IconChevronRight size={22} /></button>
    </div>
  )
}
