import {
  BadgeDollarSign,
  Banknote,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  ListChecks,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { money } from '../../lib/format'
import type { FinancialSummary, OperationalReport } from './types'
import './insights.css'

const integer = new Intl.NumberFormat('pt-BR')

export function orderNumber(number: number) {
  return `OS-${String(number).padStart(5, '0')}`
}

export function Metric({
  icon: Icon,
  label,
  tone = 'blue',
  value,
  extra,
}: {
  icon: LucideIcon
  label: string
  tone?: string
  value: ReactNode
  extra?: string
}) {
  return (
    <div className="card insight-metric">
      <div className="insight-metric-top">
        <span className={`insight-metric-icon insight-tone-${tone}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <p>{label}</p>
      </div>
      <strong>{value}</strong>
      {extra && <small title={extra}>{extra}</small>}
    </div>
  )
}

export function OperationMetrics({
  report,
  customers,
}: {
  report: OperationalReport
  customers?: number
}) {
  return (
    <div className="insight-metric-grid">
      <Metric icon={ClipboardList} label="Total de ordens" value={integer.format(report.total)} />
      <Metric
        icon={ListChecks}
        tone="violet"
        label="Ordens abertas"
        value={integer.format(report.open)}
      />
      <Metric icon={Wrench} tone="cyan" label="Em execução" value={integer.format(report.inProgress)} />
      <Metric
        icon={ListChecks}
        tone="green"
        label="Concluídas"
        value={integer.format(report.completed)}
      />
      <Metric icon={Clock3} tone="amber" label="Atrasadas" value={integer.format(report.overdue)} />
      {customers !== undefined && (
        <Metric
          icon={Users}
          tone="blue"
          label="Clientes cadastrados"
          value={integer.format(customers)}
        />
      )}
    </div>
  )
}

export function FinanceMetrics({
  summary,
  detail = false,
}: {
  summary: FinancialSummary
  detail?: boolean
}) {
  return (
    <div className="insight-metric-grid insight-metric-grid-finance">
      <Metric
        icon={BadgeDollarSign}
        tone="blue"
        label="Faturamento"
        value={money(summary.billed)}
        extra={detail ? 'Ordens concluídas no período' : undefined}
      />
      <Metric
        icon={Banknote}
        tone="green"
        label="Recebido"
        value={money(summary.received)}
        extra={detail ? 'Pagamentos recebidos no período' : undefined}
      />
      <Metric
        icon={Clock3}
        tone="amber"
        label="A receber"
        value={money(summary.pending)}
        extra={detail ? 'Saldo de ordens iniciadas no período' : undefined}
      />
      <Metric
        icon={CircleDollarSign}
        tone="violet"
        label="Ticket médio"
        value={money(summary.averageOrder)}
        extra={detail ? 'Por ordem faturada' : undefined}
      />
    </div>
  )
}
