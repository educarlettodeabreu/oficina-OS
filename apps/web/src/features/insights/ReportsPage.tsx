import { useQuery } from '@tanstack/react-query'
import { ChartNoAxesCombined, ClipboardList, Download } from 'lucide-react'
import { useState } from 'react'
import { DataState, PageHeader } from '../../components/ui'
import { api, apiUrl, query } from '../../lib/api'
import { useAuth } from '../auth/auth'
import { FinancialChart, OrderChart, RankingChart, StatusChart } from './charts'
import { FinanceMetrics, OperationMetrics } from './components'
import { PeriodPicker, usePeriod } from './period'
import type { FinancialReport, OperationalReport } from './types'

export function ReportsPage() {
  const { timezone, user } = useAuth()
  const [active, setActive] = useState<'operations' | 'financial'>('operations')
  const financeAllowed = user?.role === 'ADMIN'
  const operations = active === 'operations' || !financeAllowed
  const period = usePeriod(timezone, 'month')
  const filter = query(period.current)
  const operationReport = useQuery({
    queryKey: ['operations-report', period.current],
    queryFn: ({ signal }) => api<OperationalReport>('/reports/operations' + filter, { signal }),
    enabled: operations,
  })
  const financialReport = useQuery({
    queryKey: ['financial-report', period.current],
    queryFn: ({ signal }) => api<FinancialReport>('/reports/financial' + filter, { signal }),
    enabled: !operations,
  })
  const report = operations ? operationReport : financialReport
  const filename = operations ? 'operations' : 'financial'
  return (
    <div className="insight-page">
      <PageHeader
        title="Relatórios"
        description="Analise as ordens de serviço e exporte os registros do período."
        actions={
          <>
            <PeriodPicker {...period} />
            <a className="button secondary" href={apiUrl(`/reports/${filename}.csv` + filter)} download>
              <Download size={16} /> Exportar CSV
            </a>
          </>
        }
      />
      {financeAllowed && (
        <div className="insight-report-switch" aria-label="Tipo de relatório">
          <button type="button" aria-pressed={operations} onClick={() => setActive('operations')}>
            <ClipboardList size={17} /> Operacional
          </button>
          <button type="button" aria-pressed={!operations} onClick={() => setActive('financial')}>
            <ChartNoAxesCombined size={17} /> Financeiro
          </button>
        </div>
      )}
      <DataState loading={report.isPending} error={report.error} onRetry={() => void report.refetch()}>
        {operations && operationReport.data && (
          <>
            <OperationMetrics report={operationReport.data} />
            <div className="insight-split">
              <OrderChart series={operationReport.data.orders} large />
              <StatusChart statuses={operationReport.data.statuses} total={operationReport.data.total} />
            </div>
            <div className="insight-chart-grid insight-chart-grid-two">
              <RankingChart
                title="Serviços mais realizados"
                description="Quantidade de itens executados"
                data={operationReport.data.services}
                tone="teal"
              />
              <RankingChart
                title="Produtividade da equipe"
                description="Ordens concluídas por técnico"
                data={operationReport.data.technicians}
                tone="violet"
              />
            </div>
          </>
        )}
        {!operations && financialReport.data && (
          <>
            <FinanceMetrics summary={financialReport.data.summary} detail />
            <FinancialChart series={financialReport.data.series} />
          </>
        )}
      </DataState>
    </div>
  )
}
