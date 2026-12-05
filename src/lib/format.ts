const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const fmt = (n: number) => inr.format(Math.round(n))
export const fmtExact = (n: number) => (Number.isInteger(n) ? inr.format(n) : inr2.format(n))

export function fmtPct(n: number): string {
  const r = Math.round(n)
  return `${r > 0 ? '+' : ''}${r}%`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthName = (m: number) => MONTHS[m]

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const now = new Date()
  const base = `${d} ${MONTHS[m - 1]}`
  return y === now.getFullYear() ? base : `${base} ${y}`
}
