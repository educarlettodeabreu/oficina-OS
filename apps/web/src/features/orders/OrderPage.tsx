import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Download,
  History,
  Pencil,
  Printer,
  RefreshCw,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ApiError, api, apiPage, apiUrl, query } from '../../lib/api'
import type { History as HistoryEntry, Order, Payment } from '../../lib/entities'
import { dateTime, financialLabels, money, paymentLabels, statusLabels } from '../../lib/format'
import {
  Button,
  DataState,
  ErrorNotice,
  FormField,
  Modal,
  PageHeader,
  Pager,
  Section,
  StatusBadge,
  Toast,
} from '../../components/ui'
import { MessagePage } from '../../layouts/MessagePage'
import { useAuth } from '../auth/auth'
import OrderForm from './OrderForm'

const transitions: Record<string, string[]> = {
  OPEN: ['DIAGNOSIS', 'CANCELED'],
  DIAGNOSIS: ['AWAITING_APPROVAL', 'CANCELED'],
  AWAITING_APPROVAL: ['DIAGNOSIS', 'APPROVED', 'CANCELED'],
  APPROVED: ['IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['AWAITING_PARTS', 'COMPLETED', 'CANCELED'],
  AWAITING_PARTS: ['IN_PROGRESS', 'CANCELED'],
  COMPLETED: ['DELIVERED'],
}
const technicalTransitions = new Set([
  'DIAGNOSIS',
  'AWAITING_APPROVAL',
  'IN_PROGRESS',
  'AWAITING_PARTS',
  'COMPLETED',
])
const actionLabels: Record<string, string> = {
  CREATE: 'Ordem criada',
  CREATED: 'Ordem criada',
  UPDATE: 'Ordem atualizada',
  UPDATED: 'Ordem atualizada',
  STATUS: 'Status alterado',
  STATUS_CHANGED: 'Status alterado',
  PAYMENT: 'Pagamento registrado',
  PAYMENT_RECORDED: 'Pagamento registrado',
}

function StatusForm({
  order,
  statuses,
  onClose,
  onSaved,
}: {
  order: Order
  statuses: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<unknown>()
  const [submitting, setSubmitting] = useState(false)
  return (
    <Modal
      title="Atualizar status"
      description={`Status atual: ${statusLabels[order.status] ?? order.status}`}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setSubmitting(true)
          setError(undefined)
          try {
            await api(`/orders/${order.id}/status`, {
              method: 'POST',
              body: { status, ...(status === 'CANCELED' ? { reason: reason.trim() } : {}) },
            })
            onSaved()
            onClose()
          } catch (cause) {
            setError(cause)
          } finally {
            setSubmitting(false)
          }
        }}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Novo status" name="order-status">
              <select
                id="order-status"
                className="control"
                required
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">Selecione</option>
                {statuses.map((key) => (
                  <option key={key} value={key}>
                    {statusLabels[key]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          {status === 'CANCELED' && (
            <div className="full-width">
              <FormField label="Justificativa de cancelamento" name="order-cancel">
                <textarea
                  id="order-cancel"
                  className="control"
                  rows={3}
                  required
                  minLength={3}
                  maxLength={2000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </FormField>
            </div>
          )}
          <div className="full-width">
            <ErrorNotice error={error} />
          </div>
        </div>
        <footer className="form-actions">
          <Button onClick={onClose}>Voltar</Button>
          <Button
            variant={status === 'CANCELED' ? 'danger' : 'primary'}
            type="submit"
            disabled={!status || submitting}
          >
            {submitting ? 'Atualizando…' : 'Confirmar alteração'}
          </Button>
        </footer>
      </form>
    </Modal>
  )
}

function TechnicalForm({
  order,
  onClose,
  onSaved,
}: {
  order: Order
  onClose: () => void
  onSaved: () => void
}) {
  const canMarkExecution = ['IN_PROGRESS', 'AWAITING_PARTS'].includes(order.status)
  const [diagnosis, setDiagnosis] = useState(order.diagnosis ?? '')
  const [technicalNotes, setTechnicalNotes] = useState(order.technicalNotes ?? '')
  const [executedItemIds, setExecutedItemIds] = useState(
    order.items?.filter((item) => item.executed).map((item) => item.id) ?? [],
  )
  const [error, setError] = useState<unknown>()
  const [submitting, setSubmitting] = useState(false)
  return (
    <Modal title="Editar informações técnicas" onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setSubmitting(true)
          setError(undefined)
          try {
            await api(`/orders/${order.id}`, {
              method: 'PATCH',
              body: {
                diagnosis: diagnosis.trim() || null,
                technicalNotes: technicalNotes.trim() || null,
                ...(canMarkExecution ? { executedItemIds } : {}),
              },
            })
            onSaved()
            onClose()
          } catch (cause) {
            setError(cause)
          } finally {
            setSubmitting(false)
          }
        }}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Diagnóstico técnico" name="tech-diagnosis">
              <textarea
                id="tech-diagnosis"
                className="control"
                rows={4}
                maxLength={8000}
                value={diagnosis}
                onChange={(event) => setDiagnosis(event.target.value)}
              />
            </FormField>
          </div>
          <div className="full-width">
            <FormField label="Observações técnicas" name="tech-notes">
              <textarea
                id="tech-notes"
                className="control"
                rows={4}
                maxLength={8000}
                value={technicalNotes}
                onChange={(event) => setTechnicalNotes(event.target.value)}
              />
            </FormField>
          </div>
          {canMarkExecution && Boolean(order.items?.length) && (
            <fieldset className="full-width execution-fieldset">
              <legend>Serviços executados</legend>
              {order.items?.map((item) => (
                <label className="check-label" key={item.id}>
                  <input
                    type="checkbox"
                    checked={executedItemIds.includes(item.id)}
                    onChange={(event) =>
                      setExecutedItemIds((ids) =>
                        event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id),
                      )
                    }
                  />{' '}
                  {item.name}
                </label>
              ))}
            </fieldset>
          )}
          <div className="full-width">
            <ErrorNotice error={error} />
          </div>
        </div>
        <footer className="form-actions">
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" disabled={submitting}>
            {submitting ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </footer>
      </form>
    </Modal>
  )
}

export default function OrderPage() {
  const { id } = useParams()
  const { user, timezone } = useAuth()
  const admin = user?.role === 'ADMIN'
  const tech = user?.role === 'TECHNICIAN'
  const cache = useQueryClient()
  const location = useLocation()
  const order = useQuery({ queryKey: ['/orders', id], queryFn: () => api<Order>(`/orders/${id}`) })
  const [paymentPage, setPaymentPage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const payments = useQuery({
    queryKey: ['/orders', id, 'payments', paymentPage],
    queryFn: () =>
      apiPage<Payment>(`/orders/${id}/payments` + query({ page: paymentPage, pageSize: 8 })),
    enabled: !tech && Boolean(order.data),
  })
  const history = useQuery({
    queryKey: ['/orders', id, 'history', historyPage],
    queryFn: () =>
      apiPage<HistoryEntry>(`/orders/${id}/history` + query({ page: historyPage, pageSize: 8 })),
    enabled: Boolean(order.data),
  })
  const [statusOpen, setStatusOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState(() =>
    (location.state as { created?: boolean } | null)?.created ? 'Ordem de serviço criada.' : '',
  )
  const data = order.data
  const allowedStatuses = ((data && transitions[data.status]) || []).filter((status) =>
    tech ? technicalTransitions.has(status) : status !== 'CANCELED' || Number(data?.paid ?? 0) === 0,
  )
  const canEdit = data && !['COMPLETED', 'DELIVERED', 'CANCELED'].includes(data.status)
  function refresh(nextMessage: string) {
    void cache.invalidateQueries({ queryKey: ['/orders'] })
    void cache.invalidateQueries({ queryKey: ['dashboard'] })
    void cache.invalidateQueries({ queryKey: ['operations-report'] })
    void cache.invalidateQueries({ queryKey: ['financial-report'] })
    setMessage(nextMessage)
  }

  if (order.error instanceof ApiError && [403, 404].includes(order.error.status)) {
    return <MessagePage unauthorized={order.error.status === 403} />
  }

  return (
    <>
      <Link className="back-link no-print" to="/ordens">
        <ArrowLeft size={17} /> Ordens de serviço
      </Link>
      <DataState loading={order.isPending} error={order.error} onRetry={() => void order.refetch()}>
        {data && (
          <>
            <PageHeader
              title={`Ordem de serviço #${data.number}`}
              description={`Aberta em ${dateTime(data.createdAt, timezone)}`}
              actions={
                editing && !tech ? undefined : (
                  <>
                    <Button onClick={() => window.print()}>
                      <Printer size={17} /> Imprimir
                    </Button>
                    <a
                      className="button"
                      href={apiUrl(`/orders/${id}/pdf`)}
                      download={`OS-${data.number}.pdf`}
                    >
                      <Download size={17} /> Baixar PDF
                    </a>
                    {canEdit && (
                      <Button onClick={() => setEditing(true)}>
                        <Pencil size={17} /> {tech ? 'Editar informações técnicas' : 'Editar ordem'}
                      </Button>
                    )}
                    {allowedStatuses.length > 0 && (
                      <Button variant="primary" onClick={() => setStatusOpen(true)}>
                        <RefreshCw size={17} /> Atualizar status
                      </Button>
                    )}
                  </>
                )
              }
            />
            {editing && !tech ? (
              <OrderForm
                order={data}
                onCancel={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false)
                  refresh('Ordem atualizada.')
                }}
              />
            ) : (
              <>
                <div className="order-summary">
                  <div className="card">
                    <span className="summary-icon">
                      <ClipboardList size={19} />
                    </span>
                    <div>
                      <small>Status</small>
                      <StatusBadge status={data.status} />
                    </div>
                  </div>
                  <div className="card">
                    <span className="summary-icon">
                      <UserRound size={19} />
                    </span>
                    <div>
                      <small>Técnico responsável</small>
                      <strong>{data.technician?.name ?? 'Sem atribuição'}</strong>
                    </div>
                  </div>
                  <div className="card">
                    <span className="summary-icon">
                      <CalendarDays size={19} />
                    </span>
                    <div>
                      <small>Prazo estimado</small>
                      <strong>{dateTime(data.dueAt, timezone)}</strong>
                    </div>
                  </div>
                  {!tech && (
                    <div className="card">
                      <span className="summary-icon">
                        <CreditCard size={19} />
                      </span>
                      <div>
                        <small>Total da ordem</small>
                        <strong>{money(data.total)}</strong>
                      </div>
                    </div>
                  )}
                </div>
                <div className="order-detail-layout">
                  <div className="detail-main">
                    <Section
                      title="Atendimento"
                      actions={<StatusBadge status={data.priority} dot={false} />}
                      className="panel"
                    >
                      <div className="panel-body">
                        <dl className="details-grid detail-notes">
                          <div>
                            <dt>Cliente</dt>
                            <dd>
                              {!tech && data.customer ? (
                                <Link className="table-link" to={`/clientes/${data.customerId}`}>
                                  {data.customer.name}
                                </Link>
                              ) : (
                                (data.customer?.name ?? '—')
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>Equipamento</dt>
                            <dd>
                              {data.equipment
                                ? [data.equipment.type, data.equipment.brand, data.equipment.model]
                                    .filter(Boolean)
                                    .join(' · ')
                                : '—'}
                            </dd>
                          </div>
                          <div>
                            <dt>Conclusão</dt>
                            <dd>{dateTime(data.completedAt, timezone)}</dd>
                          </div>
                          <div className="full-width">
                            <dt>Descrição do problema</dt>
                            <dd>{data.problem}</dd>
                          </div>
                          <div className="full-width">
                            <dt>Diagnóstico técnico</dt>
                            <dd>{data.diagnosis ?? '—'}</dd>
                          </div>
                          <div className="full-width">
                            <dt>Observações técnicas</dt>
                            <dd>{data.technicalNotes ?? '—'}</dd>
                          </div>
                          {!tech && data.internalNotes && (
                            <div className="full-width no-print">
                              <dt>Observações internas</dt>
                              <dd>{data.internalNotes}</dd>
                            </div>
                          )}
                          {data.cancellationReason && (
                            <div className="full-width">
                              <dt>Motivo do cancelamento</dt>
                              <dd>{data.cancellationReason}</dd>
                            </div>
                          )}
                        </dl>
                      </div>
                    </Section>
                    <Section title="Itens da ordem">
                      <DataState empty={!data.items?.length} emptyTitle="Nenhum item adicionado">
                        <div className="table-scroll">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th scope="col">Serviço</th>
                                <th scope="col">Qtd.</th>
                                {!tech && (
                                  <>
                                    <th scope="col">Valor unitário</th>
                                    <th scope="col">Desconto</th>
                                    <th scope="col">Total</th>
                                  </>
                                )}
                                <th scope="col">Execução</th>
                              </tr>
                            </thead>
                            <tbody>
                              {data.items?.map((item) => (
                                <tr key={item.id}>
                                  <td>
                                    <strong>{item.name}</strong>
                                  </td>
                                  <td>{item.quantity}</td>
                                  {!tech && (
                                    <>
                                      <td>{money(item.unitPrice)}</td>
                                      <td>{money(item.discount)}</td>
                                      <td>{money(item.total)}</td>
                                    </>
                                  )}
                                  <td>
                                    <StatusBadge
                                      status={item.executed ? 'COMPLETED' : 'INACTIVE'}
                                      label={item.executed ? 'Executado' : 'Solicitado'}
                                    />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </DataState>
                    </Section>
                  </div>
                  <div className="detail-aside no-print">
                    {!tech && (
                      <Section
                        title="Financeiro"
                        actions={
                          data.financialStatus && (
                            <StatusBadge
                              status={data.financialStatus}
                              label={financialLabels[data.financialStatus]}
                            />
                          )
                        }
                        className="panel"
                      >
                        <div className="panel-body finance-summary">
                          <dl>
                            <div>
                              <dt>Subtotal</dt>
                              <dd>{money(data.subtotal)}</dd>
                            </div>
                            <div>
                              <dt>Desconto</dt>
                              <dd>{money(data.discount)}</dd>
                            </div>
                            <div>
                              <dt>Recebido</dt>
                              <dd>{money(data.paid)}</dd>
                            </div>
                            <div>
                              <dt>Pendente</dt>
                              <dd>{money(data.pending)}</dd>
                            </div>
                          </dl>
                          {admin && data.status !== 'CANCELED' && Number(data.pending) > 0 && (
                            <Link className="button primary" to={`/financeiro?orderId=${data.id}`}>
                              <CreditCard size={17} /> Registrar pagamento
                            </Link>
                          )}
                          <h3>Pagamentos</h3>
                          <DataState
                            loading={payments.isPending}
                            error={payments.error}
                            empty={!payments.data?.data.length}
                            emptyTitle="Nenhum pagamento"
                            emptyDescription="Os pagamentos registrados aparecerão aqui."
                            onRetry={() => void payments.refetch()}
                          >
                            <ul className="compact-list">
                              {payments.data?.data.map((payment) => (
                                <li key={payment.id}>
                                  <span>
                                    <strong>{paymentLabels[payment.method] ?? payment.method}</strong>
                                    <small>{dateTime(payment.paidAt, timezone)}</small>
                                    {payment.notes && <small>{payment.notes}</small>}
                                  </span>
                                  <strong>{money(payment.amount)}</strong>
                                </li>
                              ))}
                            </ul>
                            <Pager meta={payments.data?.meta} onPage={setPaymentPage} />
                          </DataState>
                        </div>
                      </Section>
                    )}
                    <Section title="Histórico de alterações">
                      <DataState
                        loading={history.isPending}
                        error={history.error}
                        empty={!history.data?.data.length}
                        onRetry={() => void history.refetch()}
                        emptyTitle="Nenhuma alteração registrada"
                      >
                        <ul className="timeline">
                          {history.data?.data.map((entry) => (
                            <li key={entry.id}>
                              <span className="timeline-icon">
                                <History size={15} />
                              </span>
                              <div>
                                <strong>
                                  {entry.fromStatus && entry.toStatus
                                    ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                                    : (actionLabels[entry.action] ?? 'Alteração registrada')}
                                </strong>
                                <small>
                                  {entry.actor?.name ?? 'Sistema'} ·{' '}
                                  {dateTime(entry.createdAt, timezone)}
                                </small>
                                {entry.details?.reason && <p>{entry.details.reason}</p>}
                              </div>
                            </li>
                          ))}
                        </ul>
                        <Pager meta={history.data?.meta} onPage={setHistoryPage} />
                      </DataState>
                    </Section>
                  </div>
                </div>
                {statusOpen && (
                  <StatusForm
                    order={data}
                    statuses={allowedStatuses}
                    onClose={() => setStatusOpen(false)}
                    onSaved={() => refresh('Status atualizado.')}
                  />
                )}
                {tech && editing && (
                  <TechnicalForm
                    order={data}
                    onClose={() => setEditing(false)}
                    onSaved={() => refresh('Informações técnicas atualizadas.')}
                  />
                )}
              </>
            )}
          </>
        )}
      </DataState>
      {message && <Toast message={message} onClose={() => setMessage('')} />}
    </>
  )
}
