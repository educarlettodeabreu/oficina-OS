import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowUpRight, Monitor, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, DataState, PageHeader, Section, StatusBadge, Toast } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer } from '../../lib/entities'
import { date, initials } from '../../lib/format'
import { useAuth } from '../auth/auth'
import CustomerForm from './CustomerForm'

export default function CustomerPage() {
  const { id } = useParams()
  const { timezone } = useAuth()
  const cache = useQueryClient()
  const customer = useQuery({
    queryKey: ['/customers', id],
    queryFn: () => api<Customer>(`/customers/${id}`),
  })
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useState(false)
  const data = customer.data
  return (
    <>
      <Link className="back-link" to="/clientes">
        <ArrowLeft size={17} /> Clientes
      </Link>
      <DataState
        loading={customer.isPending}
        error={customer.error}
        onRetry={() => void customer.refetch()}
      >
        {data && (
          <>
            <PageHeader
              title={data.name}
              description={`Cliente desde ${date(data.createdAt, timezone)}`}
              actions={
                <>
                  {!data.archivedAt && (
                    <Link className="button primary" to={`/ordens/nova?customerId=${data.id}`}>
                      <Plus size={17} /> Nova ordem
                    </Link>
                  )}
                  <Button onClick={() => setEditing(true)}>
                    <Pencil size={16} /> Editar cliente
                  </Button>
                </>
              }
            />
            <Section
              title="Dados do cliente"
              className="panel"
              actions={
                <StatusBadge
                  status={data.archivedAt ? 'INACTIVE' : 'ACTIVE'}
                  label={data.archivedAt ? 'Arquivado' : 'Ativo'}
                />
              }
            >
              <div className="panel-body">
                <dl className="details-grid">
                  <div className="detail-person">
                    <span className="avatar avatar-soft">{initials(data.name)}</span>
                    <div>
                      <dt>Nome</dt>
                      <dd>{data.name}</dd>
                    </div>
                  </div>
                  <div>
                    <dt>CPF ou CNPJ</dt>
                    <dd>{data.document ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Telefone</dt>
                    <dd>{data.phone ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>E-mail</dt>
                    <dd>{data.email ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Endereço</dt>
                    <dd>{data.address ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Observações</dt>
                    <dd>{data.notes ?? '—'}</dd>
                  </div>
                </dl>
              </div>
            </Section>
            <div className="split-panels">
              <Section
                title="Equipamentos"
                actions={
                  <Link className="button" to={`/equipamentos?customerId=${data.id}`}>
                    Ver todos <ArrowUpRight size={15} />
                  </Link>
                }
              >
                <DataState empty={!data.equipment?.length} emptyTitle="Nenhum equipamento vinculado">
                  <ul className="detail-list">
                    {data.equipment?.map((equipment) => (
                      <li key={equipment.id}>
                        <Link to={`/equipamentos/${equipment.id}`}>
                          <Monitor size={18} />
                          <div>
                            <strong>{equipment.type}</strong>
                            <small>
                              {[equipment.brand, equipment.model].filter(Boolean).join(' ') || '—'}
                            </small>
                          </div>
                          <ArrowUpRight size={16} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </DataState>
              </Section>
              <Section
                title="Ordens recentes"
                actions={
                  <Link className="button" to={`/ordens?customerId=${data.id}`}>
                    Ver histórico <ArrowUpRight size={15} />
                  </Link>
                }
              >
                <DataState empty={!data.orders?.length} emptyTitle="Nenhuma ordem vinculada">
                  <ul className="detail-list">
                    {data.orders?.map((order) => (
                      <li key={order.id}>
                        <Link to={`/ordens/${order.id}`}>
                          <div>
                            <strong>OS #{order.number}</strong>
                            <small>{date(order.createdAt, timezone)}</small>
                          </div>
                          <StatusBadge status={order.status} />
                          <ArrowUpRight size={16} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </DataState>
              </Section>
            </div>
            {editing && (
              <CustomerForm
                customer={data}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  void cache.invalidateQueries({ queryKey: ['/customers'] })
                  setToast(true)
                }}
              />
            )}
            {toast && <Toast message="Cliente atualizado." onClose={() => setToast(false)} />}
          </>
        )}
      </DataState>
    </>
  )
}
