import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Monitor, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Collection, FilterSelect, SearchBox, useCollection } from '../../components/collection'
import { Button, IconButton, PageHeader, Toast } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer, Equipment } from '../../lib/entities'
import EquipmentForm from './EquipmentForm'

export default function EquipmentPage() {
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const customerId = params.get('customerId') ?? undefined
  const customer = useQuery({
    queryKey: ['/customers', customerId],
    queryFn: () => api<Customer>(`/customers/${customerId}`),
    enabled: Boolean(customerId),
  })
  const equipment = useCollection<Equipment>('/equipment', { customerId })
  const [editing, setEditing] = useState<Equipment | true | null>(null)
  const [toast, setToast] = useState('')

  return (
    <>
      <PageHeader
        title="Equipamentos"
        description="Consulte os equipamentos cadastrados e o histórico de manutenção."
        actions={
          <Button variant="primary" onClick={() => setEditing(true)}>
            <Plus size={18} /> Novo equipamento
          </Button>
        }
      />
      <Collection
        resource={equipment}
        headers={['Equipamento', 'Cliente', 'Número de série', 'Conservação', 'Ações']}
        emptyTitle="Nenhum equipamento encontrado"
        toolbar={
          <>
            <SearchBox
              value={equipment.search}
              onChange={equipment.setSearch}
              placeholder="Buscar por tipo, marca ou número de série"
              label="Pesquisar equipamentos"
            />
            <FilterSelect
              label="Ordenação de equipamentos"
              value={equipment.sorting}
              onChange={equipment.setSorting}
            >
              <option value="">Mais recentes</option>
              <option value="type:asc">Tipo A–Z</option>
              <option value="type:desc">Tipo Z–A</option>
            </FilterSelect>
            {customerId && (
              <Button
                onClick={() => {
                  setParams({})
                  equipment.setPage(1)
                }}
              >
                {customer.data?.name ?? 'Cliente selecionado'} <X size={14} />
              </Button>
            )}
          </>
        }
      >
        {(item) => (
          <tr key={item.id}>
            <td>
              <Link className="table-person" to={`/equipamentos/${item.id}`}>
                <span className="avatar avatar-soft">
                  <Monitor size={17} />
                </span>
                <span>
                  <strong>{item.type}</strong>
                  <small>{[item.brand, item.model].filter(Boolean).join(' ') || '—'}</small>
                </span>
              </Link>
            </td>
            <td>
              <Link className="table-link" to={`/clientes/${item.customerId}`}>
                {item.customer?.name ?? 'Cliente vinculado'}
              </Link>
            </td>
            <td>{item.serialNumber ?? '—'}</td>
            <td>{item.condition ?? '—'}</td>
            <td>
              <div className="row-actions">
                <Link
                  className="icon-button"
                  to={`/equipamentos/${item.id}`}
                  aria-label={`Ver ${item.type}`}
                >
                  <ArrowUpRight size={17} />
                </Link>
                <IconButton label={`Editar ${item.type}`} onClick={() => setEditing(item)}>
                  <Pencil size={16} />
                </IconButton>
              </div>
            </td>
          </tr>
        )}
      </Collection>
      {editing && (
        <EquipmentForm
          customerId={customerId}
          equipment={editing === true ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void cache.invalidateQueries({ queryKey: ['/equipment'] })
            void cache.invalidateQueries({ queryKey: ['/customers'] })
            setToast(editing === true ? 'Equipamento cadastrado.' : 'Equipamento atualizado.')
          }}
        />
      )}
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </>
  )
}
