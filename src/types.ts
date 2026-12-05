export type CategoryKind = 'expense' | 'investment' | 'savings'
export type TxType = 'expense' | 'credit'
export type Granularity = 'week' | 'month' | 'quarter'

export interface Household {
  id: string
  name: string
  savings_target_pct: number
  week_start: 'monday' | 'sunday'
  quarter_mode: 'calendar' | 'indian_fy'
}

export interface Person {
  id: string
  household_id: string
  name: string
  color: string
  sort_order: number
  user_id: string | null
}

export interface Category {
  id: string
  household_id: string
  name: string
  kind: CategoryKind
  color: string
  icon: string
  sort_order: number
  archived: boolean
}

export interface IncomeSource {
  id: string
  household_id: string
  name: string
  person_id: string | null
  expected_day: number | null
  is_variable: boolean
}

export interface Transaction {
  id: string
  household_id: string
  type: TxType
  amount: number
  date: string
  category_id: string | null
  income_source_id: string | null
  paid_by_person_id: string | null
  note: string | null
  photo_path: string | null
  created_at: string
}

export interface Budget {
  id: string
  household_id: string
  category_id: string
  monthly_amount: number
}

export interface TxInput {
  id?: string
  household_id: string
  type: TxType
  amount: number
  date: string
  category_id: string | null
  income_source_id: string | null
  paid_by_person_id: string | null
  note: string | null
  photo_path?: string | null
}
