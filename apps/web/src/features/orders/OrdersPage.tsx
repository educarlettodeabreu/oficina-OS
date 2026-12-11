import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, CalendarClock, Plus, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Collection,
  FilterSelect,
  Picklist,
  SearchBox,
  useCollection,
} from '../../components/collection'
import { Button, FormField, PageHeader, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer, Equipment, Order, Person } from '../../lib/entities'
import { date, money, priorityLabels, statusLabels } from '../../lib/format'
import { useAuth } from '../auth/auth'

export default function OrdersPage() {
  const { user, timezone } = useAuth()
  const tech = user?.role === 'TECHNICIAN'
  const [params, setParams] = useSearchParams()
  const customerId = params.get('customerId') ?? ''
  const equipmentId = params.get('equipmentId') ?? ''
  const [advanced, setAdvanced] = useState(Boolean(customerId || equipmentId))
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [technicianId, setTechnicianId] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [overdue, setOverdue] = useState(params.get('overdue') === 'true')
  const orders = useCollection<Order>('/orders', {
    status,
    priority,
    start,
    end,
    overdue: overdue || undefined,
    customerId,
    equipmentId,
    technicianId,
  })
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api<Person[]>('/users/technicians'),
    enabled: !tech,
  })
  const customer = useQuery({
    queryKey: ['/customers', customerId],
    queryFn: () => api<Customer>(`/customers/${customerId}`),
    enabled: !tech && Boolean(customerId),
  })
  const equipment = useQuery({
    queryKey: ['/equipment', equipmentId],
    queryFn: () => api<Equipment>(`/equipment/${equipmentId}`),
    enabled: !tech && Boolean(equipmentId),
  })
  const apply = (setter: (value: string) => void, value: string) => {
    setter(value)
    orders.setPage(1)
  }
  return (
    <>
      <PageHeader
        title="Ordens de serviço"
        description={
          tech
            ? 'Acompanhe as ordens atribuídas a você.'
            : 'Acompanhe o andamento das ordens da abertura à entrega.'
        }
        actions={
          !tech && (
            <Link className="button primary" to="/ordens/nova">
              <Plus size={18} /> Nova ordem
            </Link>
          )
        }
      />
      <Collection
        resource={orders}
        headers={[
          'Ordem',
          'Cliente e equipamento',
          'Status',
          'Prioridade',
          'Prazo',
          ...(!tech ? ['Total'] : []),
          'Ações',
        ]}
        emptyTitle="Nenhuma ordem de serviço encontrada"
        toolbar={
          <>
            <SearchBox
              value={orders.search}
              onChange={orders.setSearch}
              placeholder="Buscar pelo número da ordem"
              label="Pesquisar ordens"
            />
            <FilterSelect
              label="Status da ordem"
              value={status}
              onChange={(value) => apply(setStatus, value)}
            >
              <option value="">Todos os status</option>
              {Object.entries(statusLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </FilterSelect>
            <Button
              onClick={() => {
                setOverdue((value) => !value)
                orders.setPage(1)
              }}
              aria-pressed={overdue}
              className={overdue ? 'selected-button' : ''}
            >
              <CalendarClock size={17} /> Atrasadas
            </Button>
            <Button onClick={() => setAdvanced((value) => !value)} aria-expanded={advanced}>
              <SlidersHorizontal size={17} /> Filtros
            </Button>
            {advanced && (
              <div className="advanced-filters">
                <FormField label="Prioridade" name="orders-priority">
                  <select
                    className="control"
                    id="orders-priority"
                    value={priority}
                    onChange={(event) => apply(setPriority, event.target.value)}
                  >
                    <option value="">Todas</option>
                    {Object.entries(priorityLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </FormField>
                {!tech && (
                  <>
                    <FormField label="Cliente" name="orders-customer">
                      <Picklist<Customer>
                        id="orders-customer"
                        path="/customers"
                        value={customerId}
                        format={(item) => item.name}
                        fixed={customer.data && { id: customerId, label: customer.data.name }}
                        onChange={(value) => {
                          setParams(value ? { customerId: value } : {})
                          orders.setPage(1)
                        }}
                      />
                    </FormField>
                    <FormField label="Técnico" name="orders-technician">
                      <select
                        id="orders-technician"
                        className="control"
                        value={technicianId}
                        onChange={(event) => apply(setTechnicianId, event.target.value)}
                      >
                        <option value="">Todos</option>
                        {technicians.data?.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  </>
                )}
                <FormField label="Data inicial" name="orders-start">
                  <input
                    id="orders-start"
                    type="date"
                    className="control"
                    value={start}
                    max={end || undefined}
                    onChange={(event) => apply(setStart, event.target.value)}
                  />
                </FormField>
                <FormField label="Data final" name="orders-end">
                  <input
                    id="orders-end"
                    type="date"
                    className="control"
                    value={end}
                    min={start || undefined}
                    onChange={(event) => apply(setEnd, event.target.value)}
                  />
                </FormField>
                <FormField label="Ordenação" name="orders-sort">
                  <select
                    id="orders-sort"
                    className="control"
                    value={orders.sorting}
                    onChange={(event) => orders.setSorting(event.target.value)}
                  >
                    <option value="">Mais recentes</option>
                    <option value="createdAt:asc">Mais antigas</option>
                    <option value="number:desc">Maior número</option>
                    <option value="dueAt:asc">Prazo mais próximo</option>
                  </select>
                </FormField>
                {equipmentId && (
                  <Button
                    onClick={() => {
                      setParams(customerId ? { customerId } : {})
                      orders.setPage(1)
                    }}
                  >
                    {equipment.data?.type ?? 'Equipamento selecionado'} <X size={14} />
                  </Button>
                )}
              </div>
            )}
          </>
        }
      >
        {(order) => (
          <tr key={order.id}>
            <td>
              <Link className="table-link order-number" to={`/ordens/${order.id}`}>
                OS #{order.number}
              </Link>
              <small className="table-note">{date(order.createdAt, timezone)}</small>
            </td>
            <td>
              <strong>{order.customer?.name ?? '—'}</strong>
              <small className="table-note">{order.equipment?.type ?? 'Sem equipamento'}</small>
            </td>
            <td>
              <StatusBadge status={order.status} />
            </td>
            <td>
              <StatusBadge status={order.priority} dot={false} />
            </td>
            <td>{date(order.dueAt, timezone)}</td>
            {!tech && <td>{money(order.total)}</td>}
            <td>
              <Link
                className="icon-button"
                to={`/ordens/${order.id}`}
                aria-label={`Ver ordem ${order.number}`}
              >
                <ArrowUpRight size={17} />
              </Link>
            </td>
          </tr>
        )}
      </Collection>
    </>
  )
}
