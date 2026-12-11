import { useId } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { DataState, Section } from '../../components/ui'
import { money, statusLabels } from '../../lib/format'
import type { FinancialChartPoint, NamedCount, OperationalReport } from './types'

const chartColors: Record<string, string> = {
  OPEN: '#3975f7',
  DIAGNOSIS: '#8763ed',
  AWAITING_APPROVAL: '#eea23f',
  APPROVED: '#22afa0',
  IN_PROGRESS: '#597de4',
  AWAITING_PARTS: '#ed825a',
  COMPLETED: '#28b58e',
  DELIVERED: '#77c557',
  CANCELED: '#ec6781',
}

const currencyAxis = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})

function labelForPeriod(period: string) {
  const isMonth = period.length === 7
  const date = new Date(period + (isMonth ? '-01' : '') + 'T12:00:00Z')
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    ...(isMonth ? { year: '2-digit' } : { day: '2-digit' }),
    timeZone: 'UTC',
  })
    .format(date)
    .replaceAll('.', '')
    .replace(' de ', '/')
}

const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  boxShadow: 'var(--shadow)',
  color: 'var(--text)',
}

const tickStyle = { fontSize: 11, fill: 'var(--muted)' }

export function FinancialChart({ series }: { series: FinancialChartPoint[] }) {
  const id = useId()
  const points = series.map(({ period, billed, received }) => ({
    period,
    billed: Number(billed),
    received: Number(received),
  }))
  const hasData = points.some((point) => point.billed || point.received)
  return (
    <Section
      title="Faturamento e recebimentos"
      description="Evolução mensal no período selecionado"
      className="insight-chart"
    >
      <DataState
        empty={!hasData}
        emptyTitle="Sem movimentação financeira"
        emptyDescription="Valores registrados neste período aparecem no gráfico."
      >
        <div
          className="insight-chart-finance"
          role="img"
          aria-label="Série mensal de faturamento e pagamentos recebidos"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 12, right: 18, left: 8, bottom: 5 }}>
              <defs>
                <linearGradient id={id + '-billed'} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#4775fa" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#4775fa" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={id + '-received'} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#26b398" stopOpacity={0.16} />
                  <stop offset="100%" stopColor="#26b398" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis
                dataKey="period"
                tickFormatter={labelForPeriod}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
                minTickGap={20}
              />
              <YAxis
                width={64}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => currencyAxis.format(Number(value))}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => labelForPeriod(String(value))}
                formatter={(value, name) => [money(Number(value)), String(name)]}
              />
              <Area
                type="monotone"
                name="Faturamento"
                dataKey="billed"
                stroke="#4775fa"
                strokeWidth={2.5}
                fill={`url(#${id}-billed)`}
                dot={points.length === 1}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                name="Recebimentos"
                dataKey="received"
                stroke="#26b398"
                strokeWidth={2.5}
                fill={`url(#${id}-received)`}
                dot={points.length === 1}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="insight-chart-legend" aria-hidden="true">
          <span>
            <i style={{ background: '#4775fa' }} /> Faturamento
          </span>
          <span>
            <i style={{ background: '#26b398' }} /> Recebimentos
          </span>
        </div>
      </DataState>
    </Section>
  )
}

export function StatusChart({ statuses, total }: Pick<OperationalReport, 'statuses' | 'total'>) {
  const points = statuses.map(({ status, count }) => ({
    status,
    count,
    name: statusLabels[status] ?? status,
  }))
  return (
    <Section
      title="Ordens por status"
      description="Distribuição das ordens no período"
      className="insight-chart insight-status-card"
    >
      <DataState
        empty={!total}
        emptyTitle="Sem ordens no período"
        emptyDescription="Novas ordens serão incluídas na distribuição."
      >
        <div className="insight-donut-frame">
          <div className="insight-donut" role="img" aria-label="Distribuição de ordens por status">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={points}
                  dataKey="count"
                  nameKey="name"
                  innerRadius="63%"
                  outerRadius="90%"
                  paddingAngle={4}
                  cornerRadius={3}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {points.map(({ status }) => (
                    <Cell key={status} fill={chartColors[status] ?? '#83a1ca'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="insight-donut-total">
            <strong>{total}</strong>
            <span>Ordens</span>
          </p>
        </div>
        <ul className="insight-status-legend">
          {points.map(({ status, count, name }) => (
            <li key={status}>
              <i style={{ background: chartColors[status] ?? '#83a1ca' }} aria-hidden="true" />
              <span title={name}>{name}</span>
              <strong>{count}</strong>
            </li>
          ))}
        </ul>
      </DataState>
    </Section>
  )
}

export function OrderChart({
  series,
  large = false,
}: {
  series: OperationalReport['orders']
  large?: boolean
}) {
  return (
    <Section
      title="Ordens por período"
      description="Aberturas de ordens de serviço"
      className="insight-chart"
    >
      <DataState
        empty={!series.some((point) => point.count)}
        emptyTitle="Sem ordens no período"
        emptyDescription="Aberturas de ordens aparecerão no gráfico."
      >
        <div
          className={large ? 'insight-chart-finance' : 'insight-chart-small'}
          role="img"
          aria-label="Aberturas de ordens de serviço por período"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={series}
              margin={{ top: 10, right: 15, left: 1, bottom: 0 }}
              barCategoryGap={7}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis
                dataKey="period"
                tickFormatter={labelForPeriod}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
                minTickGap={14}
              />
              <YAxis
                allowDecimals={false}
                tick={tickStyle}
                tickLine={false}
                axisLine={false}
                width={28}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => labelForPeriod(String(value))}
                cursor={{ fill: 'var(--primary-soft)' }}
              />
              <Bar
                dataKey="count"
                name="Ordens abertas"
                fill="#5483f8"
                radius={[5, 5, 0, 0]}
                maxBarSize={38}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DataState>
    </Section>
  )
}

export function RankingChart({
  title,
  description,
  data,
  tone,
}: {
  title: string
  description: string
  data: NamedCount[]
  tone: 'teal' | 'violet'
}) {
  const maximum = data[0]?.count ?? 0
  return (
    <Section title={title} description={description} className="insight-chart">
      <DataState
        empty={!data.length}
        emptyTitle="Sem registros no período"
        emptyDescription="Os totais serão exibidos após a conclusão das ordens."
      >
        <ol className={`insight-ranking insight-ranking-${tone}`}>
          {data.map((value) => (
            <li key={value.id}>
              <div>
                <span title={value.name}>{value.name}</span>
                <strong>{value.count}</strong>
              </div>
              <div className="insight-ranking-track">
                <span style={{ width: `${(value.count / maximum) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </DataState>
    </Section>
  )
}
