import { zodResolver } from '@hookform/resolvers/zod'
import { paymentMethods as methods } from '@ordem/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Download, Plus, Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import {
  Button,
  DataState,
  ErrorNotice,
  FormField,
  Modal,
  PageHeader,
  Pager,
  Section,
  Toast,
} from '../../components/ui'
import { api, apiPage, apiUrl, query } from '../../lib/api'
import { dateTime, money, paymentLabels, timestampInZone } from '../../lib/format'
import { useDebounce } from '../../lib/useDebounce'
import { useAuth } from '../auth/auth'
import { FinancialChart } from './charts'
import { FinanceMetrics, orderNumber } from './components'
import { PeriodPicker, usePeriod } from './period'
import type { FinancialReport, PayableOrder, Payment } from './types'

const paymentForm = z.object({
  orderId: z.string().min(1, 'Selecione uma ordem de serviço.'),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,10}([,.]\d{1,2})?$/, 'Digite um valor com até duas casas decimais.')
    .refine((value) => /[1-9]/.test(value), 'O valor deve ser superior a zero.'),
  method: z.enum(methods),
  paidAt: z.string(),
  notes: z.string().trim().max(500, 'Digite até 500 caracteres.'),
})
type FormValues = z.input<typeof paymentForm>

function paymentId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const values = crypto.getRandomValues(new Uint8Array(16))
  values[6] = (values[6] & 0x0f) | 0x40
  values[8] = (values[8] & 0x3f) | 0x80
  const hex = Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
    '-',
  )
}

function PaymentModal({
  timezone,
  initialOrderId,
  onClose,
  onSaved,
}: {
  timezone: string
  initialOrderId?: string
  onClose: () => void
  onSaved: () => void
}) {
  const cache = useQueryClient()
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search)
  const session = useRef<{ payload: string; key: string } | null>(null)
  const { control, register, handleSubmit, formState, setError } = useForm<FormValues>({
    resolver: zodResolver(paymentForm),
    defaultValues: { orderId: initialOrderId ?? '', amount: '', method: 'PIX', paidAt: '', notes: '' },
  })
  const orderId = useWatch({ control, name: 'orderId' })
  const orders = useQuery({
    queryKey: ['/orders', 'payables', debounced],
    queryFn: ({ signal }) =>
      apiPage<PayableOrder>('/orders' + query({ page: 1, pageSize: 30, search: debounced }), { signal }),
  })
  const selected = useQuery({
    queryKey: ['/orders', orderId, 'payment'],
    queryFn: ({ signal }) => api<PayableOrder>(`/orders/${orderId}`, { signal }),
    enabled: Boolean(orderId),
  })
  const submit = useMutation({
    mutationFn: ({
      orderId: selectedId,
      ...payment
    }: Omit<FormValues, 'paidAt'> & { paidAt?: string }) => {
      const payload = JSON.stringify({ orderId: selectedId, ...payment })
      if (session.current?.payload !== payload) {
        session.current = { payload, key: paymentId() }
      }
      return api(`/orders/${selectedId}/payments`, {
        method: 'POST',
        body: { ...payment, idempotencyKey: session.current.key },
      })
    },
    onSuccess: () => {
      for (const key of ['payments', 'financial-report', 'dashboard', '/orders']) {
        void cache.invalidateQueries({ queryKey: [key] })
      }
      onSaved()
    },
  })

  const choices = (orders.data?.data ?? []).filter(
    (order) => order.status !== 'CANCELED' && /[1-9]/.test(order.pending ?? ''),
  )
  const ineligible =
    selected.data && (selected.data.status === 'CANCELED' || !/[1-9]/.test(selected.data.pending ?? ''))
  if (selected.data && !choices.some((choice) => choice.id === selected.data?.id))
    choices.unshift(selected.data)
  const { errors } = formState
  return (
    <Modal
      title="Registrar pagamento"
      description="Informe um valor recebido externamente para a ordem de serviço."
      onClose={() => {
        if (!submit.isPending) onClose()
      }}
    >
      <form
        className="insight-payment-form"
        onSubmit={handleSubmit((values) => {
          let paidAt: string | undefined
          try {
            if (values.paidAt) paidAt = timestampInZone(values.paidAt, timezone)
          } catch {
            setError('paidAt', { message: 'Esse horário não existe no fuso configurado.' })
            return
          }
          const [integer, fraction = ''] = values.amount.trim().replace(',', '.').split('.')
          const amount = integer.replace(/^0+(?=\d)/, '') + '.' + fraction.padEnd(2, '0')
          submit.mutate({ ...values, amount, paidAt })
        })}
      >
        <FormField label="Pesquisar ordem" name="payment-search">
          <div className="insight-search">
            <Search size={16} />
            <input
              id="payment-search"
              className="control"
              type="search"
              placeholder="Número da ordem ou cliente"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </FormField>
        <FormField
          label="Ordem de serviço"
          name="payment-order"
          error={errors.orderId?.message}
          hint={
            selected.data?.pending !== undefined
              ? `Saldo da ordem: ${money(selected.data.pending)}`
              : undefined
          }
        >
          <Controller
            control={control}
            name="orderId"
            render={({ field }) => (
              <select id="payment-order" className="control" {...field}>
                <option value="">
                  {orders.isPending ? 'Carregando ordens…' : 'Selecione uma ordem'}
                </option>
                {field.value && !choices.some((order) => order.id === field.value) && (
                  <option key={field.value} value={field.value}>
                    Ordem selecionada
                  </option>
                )}
                {choices.map((order) => (
                  <option key={order.id} value={order.id}>
                    {orderNumber(order.number)} · {order.customer.name}
                  </option>
                ))}
              </select>
            )}
          />
          <ErrorNotice error={orders.error ?? selected.error} />
        </FormField>
        <div className="insight-field-grid">
          <FormField label="Valor" name="payment-amount" error={errors.amount?.message}>
            <input
              id="payment-amount"
              className="control"
              inputMode="decimal"
              placeholder="0,00"
              {...register('amount')}
            />
          </FormField>
          <FormField label="Forma de pagamento" name="payment-method" error={errors.method?.message}>
            <select id="payment-method" className="control" {...register('method')}>
              {methods.map((method) => (
                <option key={method} value={method}>
                  {paymentLabels[method]}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField
          label="Data do pagamento"
          name="payment-date"
          error={errors.paidAt?.message}
          hint="Opcional. Usa a data e hora atuais se deixado em branco."
        >
          <input id="payment-date" className="control" type="datetime-local" {...register('paidAt')} />
        </FormField>
        <FormField label="Observações" name="payment-notes" error={errors.notes?.message}>
          <textarea
            id="payment-notes"
            className="control"
            rows={2}
            placeholder="Ex. primeira parcela"
            {...register('notes')}
          />
        </FormField>
        <ErrorNotice error={submit.error} />
        <div className="insight-modal-actions">
          <Button onClick={onClose} disabled={submit.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={submit.isPending || !selected.data || selected.isFetching || Boolean(ineligible)}
          >
            {submit.isPending ? 'Registrando…' : 'Registrar pagamento'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function FinancePage() {
  const { timezone } = useAuth()
  const period = usePeriod(timezone, 'month')
  const [params, setParams] = useSearchParams()
  const rawOrderId = params.get('orderId')
  const initialOrderId = rawOrderId && /^[a-z0-9]{20,32}$/i.test(rawOrderId) ? rawOrderId : undefined
  const [opened, setOpened] = useState(false)
  const [toast, setToast] = useState(false)
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState('')
  const [position, setPosition] = useState({ key: '', page: 1 })
  const debounced = useDebounce(search)
  const filter = query({ ...period.current, search: debounced, method })
  const page = position.key === filter ? position.page : 1
  const report = useQuery({
    queryKey: ['financial-report', period.current],
    queryFn: ({ signal }) =>
      api<FinancialReport>('/reports/financial' + query(period.current), { signal }),
  })
  const payments = useQuery({
    queryKey: ['payments', filter, page],
    queryFn: ({ signal }) =>
      apiPage<Payment>('/payments' + query({ ...period.current, page, search: debounced, method }), {
        signal,
      }),
  })
  const close = () => {
    if (initialOrderId !== undefined) {
      const next = new URLSearchParams(params)
      next.delete('orderId')
      setParams(next, { replace: true })
    }
    setOpened(false)
  }
  const paymentCount = payments.data?.meta.total
  return (
    <div className="insight-page">
      <PageHeader
        title="Financeiro"
        description="Acompanhe os recebimentos e os saldos das ordens de serviço."
        actions={
          <>
            <PeriodPicker {...period} />
            <Button variant="primary" onClick={() => setOpened(true)}>
              <Plus size={17} /> Registrar pagamento
            </Button>
          </>
        }
      />
      <DataState loading={report.isPending} error={report.error} onRetry={() => void report.refetch()}>
        {report.data && <FinanceMetrics summary={report.data.summary} detail />}
      </DataState>
      <Section
        title="Pagamentos registrados"
        description={
          paymentCount === undefined
            ? undefined
            : `${paymentCount} ${paymentCount === 1 ? 'pagamento' : 'pagamentos'} no período`
        }
        actions={
          <a className="button secondary" href={apiUrl('/reports/financial.csv' + filter)} download>
            <Download size={16} /> Exportar CSV
          </a>
        }
      >
        <div className="insight-table-filters">
          <label className="insight-search">
            <Search size={17} aria-hidden="true" />
            <input
              className="control"
              type="search"
              aria-label="Buscar pagamentos por ordem ou cliente"
              placeholder="Buscar por ordem ou cliente…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select
            className="control"
            aria-label="Filtrar por forma de pagamento"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
          >
            <option value="">Todas as formas</option>
            {methods.map((item) => (
              <option key={item} value={item}>
                {paymentLabels[item]}
              </option>
            ))}
          </select>
        </div>
        <DataState
          loading={payments.isPending}
          error={payments.error}
          onRetry={() => void payments.refetch()}
          empty={!payments.data?.data.length}
          emptyTitle="Nenhum pagamento encontrado"
          emptyDescription="Altere os filtros ou registre um recebimento."
        >
          <div className="insight-table-scroll">
            <table className="data-table insight-table">
              <thead>
                <tr>
                  <th>Ordem</th>
                  <th>Cliente</th>
                  <th>Forma de pagamento</th>
                  <th>Recebido em</th>
                  <th>Registrado por</th>
                  <th>Valor</th>
                </tr>
              </thead>
              <tbody>
                {payments.data?.data.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <Link className="insight-order-link" to={`/ordens/${payment.order.id}`}>
                        <span className="insight-table-icon">
                          <CreditCard size={15} />
                        </span>
                        <strong>{orderNumber(payment.order.number)}</strong>
                      </Link>
                    </td>
                    <td>{payment.order.customer.name}</td>
                    <td>{paymentLabels[payment.method]}</td>
                    <td>{dateTime(payment.paidAt, timezone)}</td>
                    <td>{payment.createdBy.name}</td>
                    <td className="insight-numeric">{money(payment.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            meta={payments.data?.meta}
            onPage={(next) => setPosition({ key: filter, page: next })}
          />
        </DataState>
      </Section>
      {report.data && <FinancialChart series={report.data.series} />}
      {(opened || initialOrderId !== undefined) && (
        <PaymentModal
          key={initialOrderId ?? 'new'}
          initialOrderId={initialOrderId}
          timezone={timezone}
          onClose={close}
          onSaved={() => {
            close()
            setToast(true)
          }}
        />
      )}
      {toast && <Toast message="Pagamento registrado." onClose={() => setToast(false)} />}
    </div>
  )
}
