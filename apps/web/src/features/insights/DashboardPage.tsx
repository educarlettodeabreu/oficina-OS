import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownRight,
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Plus,
  Radio,
  Wrench,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { DataState, PageHeader, Section, StatusBadge } from '../../components/ui'
import { api, query } from '../../lib/api'
import { date, dateTime, money, statusLabels } from '../../lib/format'
import { useAuth } from '../auth/auth'
import { FinancialChart, OrderChart, RankingChart, StatusChart } from './charts'
import { FinanceMetrics, OperationMetrics, orderNumber } from './components'
import { PeriodPicker, usePeriod } from './period'
import type { Activity, Dashboard, RecentOrder } from './types'

function RecentOrders({
  items,
  timezone,
  financial,
}: {
  items: RecentOrder[]
  timezone: string
  financial: boolean
}) {
  return (
    <Section
      title="Ordens recentes"
      description="Últimas ordens de serviço abertas"
      actions={
        <Link className="insight-text-link" to="/ordens">
          Ver todas <ArrowRight size={15} />
        </Link>
      }
      className="insight-recent"
    >
      <DataState
        empty={!items.length}
        emptyTitle="Nenhuma ordem recente"
        emptyDescription="As primeiras ordens deste período aparecerão aqui."
      >
        <div className="insight-table-scroll">
          <table className="data-table insight-table">
            <thead>
              <tr>
                <th>Ordem</th>
                <th>Cliente</th>
                <th>Status</th>
                {financial && <th>Valor</th>}
                <th>Abertura</th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link to={`/ordens/${order.id}`} className="insight-order-link">
                      <span className="insight-table-icon">
                        <ClipboardList size={15} />
                      </span>
                      <span>
                        <strong>{orderNumber(order.number)}</strong>
                        <small title={order.problem}>{order.problem}</small>
                      </span>
                    </Link>
                  </td>
                  <td>{order.customer.name}</td>
                  <td>
                    <StatusBadge status={order.status} />
                  </td>
                  {financial && <td className="insight-numeric">{money(order.total)}</td>}
                  <td>{date(order.createdAt, timezone)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>
    </Section>
  )
}

function RecentActivity({ items, timezone }: { items: Activity[]; timezone: string }) {
  return (
    <Section
      title="Atividades recentes"
      description="Aberturas e mudanças de status"
      className="insight-activity"
    >
      <DataState
        empty={!items.length}
        emptyTitle="Nenhuma atividade recente"
        emptyDescription="Alterações nas ordens aparecerão nesta lista."
      >
        <ul className="insight-activity-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/ordens/${item.order.id}`}>
                <span
                  className={`insight-metric-icon insight-tone-${item.action === 'CREATED' ? 'blue' : 'violet'}`}
                >
                  {item.action === 'CREATED' ? <Plus size={16} /> : <Radio size={16} />}
                </span>
                <span className="insight-activity-text">
                  <strong>
                    {orderNumber(item.order.number)} <span>·</span>{' '}
                    {item.action === 'CREATED'
                      ? 'Ordem criada'
                      : (statusLabels[item.toStatus ?? ''] ?? 'Status atualizado')}
                  </strong>
                  <small>
                    {item.actor.name} • {dateTime(item.createdAt, timezone)}
                  </small>
                </span>
                <ChevronRight className="insight-activity-chevron" size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </DataState>
    </Section>
  )
}

export function DashboardPage() {
  const { user, timezone } = useAuth()
  const period = usePeriod(timezone, '6m')
  const result = useQuery({
    queryKey: ['dashboard', period.current],
    queryFn: ({ signal }) => api<Dashboard>('/dashboard' + query(period.current), { signal }),
  })
  const finance = user?.role === 'ADMIN'
  const canCreate = finance || user?.permissions.includes('orders:write')
  const dashboard = result.data

  return (
    <div className="insight-page">
      <PageHeader
        title="Visão geral"
        description="Acompanhe as ordens e os indicadores da sua operação."
        actions={
          <>
            <PeriodPicker {...period} />
            {canCreate && (
              <Link className="button primary" to="/ordens/nova">
                <Plus size={17} /> Nova ordem
              </Link>
            )}
          </>
        }
      />
      <DataState loading={result.isPending} error={result.error} onRetry={() => void result.refetch()}>
        {dashboard && (
          <>
            <OperationMetrics report={dashboard.operations} customers={dashboard.registeredCustomers} />
            {dashboard.financial && <FinanceMetrics summary={dashboard.financial} />}
            <div className="insight-split">
              {dashboard.financialChart ? (
                <FinancialChart series={dashboard.financialChart} />
              ) : (
                <OrderChart series={dashboard.operations.orders} large />
              )}
              <StatusChart statuses={dashboard.operations.statuses} total={dashboard.operations.total} />
            </div>
            <div className="insight-split insight-feed">
              <RecentOrders
                items={dashboard.recent}
                timezone={timezone}
                financial={Boolean(dashboard.financial)}
              />
              <RecentActivity items={dashboard.activity} timezone={timezone} />
            </div>
            <div
              className={`insight-chart-grid ${dashboard.financialChart ? '' : 'insight-chart-grid-two'}`}
            >
              {dashboard.financialChart && <OrderChart series={dashboard.operations.orders} />}
              <RankingChart
                title="Serviços mais realizados"
                description="Quantidade de itens executados"
                data={dashboard.operations.services}
                tone="teal"
              />
              <RankingChart
                title="Produtividade da equipe"
                description="Ordens concluídas por técnico"
                data={dashboard.operations.technicians}
                tone="violet"
              />
            </div>
            {dashboard.operations.overdue > 0 && (
              <Link className="insight-overdue" to="/ordens?overdue=true">
                <Wrench size={16} /> Acompanhar ordens atrasadas <ArrowDownRight size={16} />
              </Link>
            )}
          </>
        )}
      </DataState>
    </div>
  )
}
