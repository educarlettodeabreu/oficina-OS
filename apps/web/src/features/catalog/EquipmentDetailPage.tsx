import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowUpRight, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, DataState, PageHeader, Section, StatusBadge, Toast } from '../../components/ui'
import { api } from '../../lib/api'
import type { Equipment } from '../../lib/entities'
import { date } from '../../lib/format'
import { useAuth } from '../auth/auth'
import EquipmentForm from './EquipmentForm'

export default function EquipmentDetailPage() {
  const { id } = useParams()
  const { timezone } = useAuth()
  const cache = useQueryClient()
  const equipment = useQuery({
    queryKey: ['/equipment', id],
    queryFn: () => api<Equipment>(`/equipment/${id}`),
  })
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useState(false)
  const data = equipment.data
  return (
    <>
      <Link className="back-link" to="/equipamentos">
        <ArrowLeft size={17} /> Equipamentos
      </Link>
      <DataState
        loading={equipment.isPending}
        error={equipment.error}
        onRetry={() => void equipment.refetch()}
      >
        {data && (
          <>
            <PageHeader
              title={data.type}
              description={
                [data.brand, data.model].filter(Boolean).join(' ') || 'Detalhes do equipamento'
              }
              actions={
                <>
                  <Link
                    className="button primary"
                    to={`/ordens/nova?customerId=${data.customerId}&equipmentId=${data.id}`}
                  >
                    <Plus size={17} /> Nova ordem
                  </Link>
                  <Button onClick={() => setEditing(true)}>
                    <Pencil size={16} /> Editar equipamento
                  </Button>
                </>
              }
            />
            <Section title="Informações do equipamento" className="panel">
              <div className="panel-body">
                <dl className="details-grid">
                  <div>
                    <dt>Cliente</dt>
                    <dd>
                      <Link className="table-link" to={`/clientes/${data.customerId}`}>
                        {data.customer?.name ?? 'Cliente vinculado'}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>Marca e modelo</dt>
                    <dd>{[data.brand, data.model].filter(Boolean).join(' ') || '—'}</dd>
                  </div>
                  <div>
                    <dt>Número de série</dt>
                    <dd>{data.serialNumber ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Conservação</dt>
                    <dd>{data.condition ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Descrição</dt>
                    <dd>{data.description ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Observações</dt>
                    <dd>{data.notes ?? '—'}</dd>
                  </div>
                </dl>
              </div>
            </Section>
            <Section
              title="Histórico de manutenção"
              actions={
                <Link className="button" to={`/ordens?equipmentId=${data.id}`}>
                  Ver histórico completo <ArrowUpRight size={15} />
                </Link>
              }
            >
              <DataState empty={!data.orders?.length} emptyTitle="Nenhuma manutenção registrada">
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
            {editing && (
              <EquipmentForm
                equipment={data}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  void cache.invalidateQueries({ queryKey: ['/equipment'] })
                  setToast(true)
                }}
              />
            )}
            {toast && <Toast message="Equipamento atualizado." onClose={() => setToast(false)} />}
          </>
        )}
      </DataState>
    </>
  )
}
