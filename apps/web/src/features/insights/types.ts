export type DatePeriod = { start: string; end: string }
export type NamedCount = { id: string; name: string; count: number }

export type OperationalReport = {
  total: number
  open: number
  inProgress: number
  completed: number
  overdue: number
  statuses: { status: string; count: number }[]
  orders: { period: string; count: number }[]
  services: NamedCount[]
  technicians: NamedCount[]
}

export type FinancialSummary = {
  billed: string
  received: string
  pending: string
  averageOrder: string
  payments: number
}

export type FinancialChartPoint = { period: string; billed: string; received: string }

export type FinancialReport = {
  period: DatePeriod
  summary: FinancialSummary
  series: FinancialChartPoint[]
}

export type RecentOrder = {
  id: string
  number: number
  customer: { name: string }
  equipment: { type: string; brand: string | null; model: string | null } | null
  status: string
  problem: string
  createdAt: string
  total?: string
}

export type Activity = {
  id: string
  action: string
  toStatus: string | null
  actor: { name: string }
  order: { id: string; number: number }
  createdAt: string
}

export type Dashboard = {
  period: DatePeriod
  operations: OperationalReport
  registeredCustomers: number
  financial: FinancialSummary | null
  financialChart: FinancialChartPoint[] | null
  recent: RecentOrder[]
  activity: Activity[]
}

export type Payment = {
  id: string
  amount: string
  method: string
  paidAt: string
  notes: string | null
  order: { id: string; number: number; customer: { name: string } }
  createdBy: { name: string }
}

export type PayableOrder = {
  id: string
  number: number
  status: string
  total: string
  paid: string
  pending?: string
  customer: { name: string }
}
