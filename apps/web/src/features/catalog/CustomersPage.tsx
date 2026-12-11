import { useQueryClient } from '@tanstack/react-query'
import { Archive, ArrowUpRight, Pencil, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmAction from '../../components/ConfirmAction'
import { Collection, FilterSelect, SearchBox, useCollection } from '../../components/collection'
import { Button, IconButton, PageHeader, StatusBadge, Toast } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer } from '../../lib/entities'
import { date, initials } from '../../lib/format'
import { useAuth } from '../auth/auth'
import CustomerForm from './CustomerForm'

export default function CustomersPage() {
  const { timezone } = useAuth()
  const cache = useQueryClient()
  const [archived, setArchived] = useState('false')
  const customers = useCollection<Customer>('/customers', { archived })
  const [editing, setEditing] = useState<Customer | true | null>(null)
  const [archiving, setArchiving] = useState<Customer | null>(null)
  const [restoring, setRestoring] = useState<Customer | null>(null)
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 4500)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Gerencie os contatos e acompanhe o histórico de atendimento."
        actions={
          <Button variant="primary" onClick={() => setEditing(true)}>
            <Plus size={18} /> Novo cliente
          </Button>
        }
      />
      <Collection
        resource={customers}
        headers={['Cliente', 'Telefone', 'Cadastrado em', 'Situação', 'Ações']}
        emptyTitle="Nenhum cliente encontrado"
        toolbar={
          <>
            <SearchBox
              value={customers.search}
              onChange={customers.setSearch}
              placeholder="Buscar por nome, e-mail ou documento"
              label="Pesquisar clientes"
            />
            <FilterSelect
              label="Situação do cliente"
              value={archived}
              onChange={(value) => {
                setArchived(value)
                customers.setPage(1)
              }}
            >
              <option value="false">Ativos</option>
              <option value="true">Arquivados</option>
            </FilterSelect>
            <FilterSelect
              label="Ordenação de clientes"
              value={customers.sorting}
              onChange={customers.setSorting}
            >
              <option value="">Nome A–Z</option>
              <option value="createdAt:desc">Mais recentes</option>
              <option value="name:desc">Nome Z–A</option>
            </FilterSelect>
          </>
        }
      >
        {(customer) => (
          <tr key={customer.id}>
            <td>
              <Link className="table-person" to={`/clientes/${customer.id}`}>
                <span className="avatar avatar-soft">{initials(customer.name)}</span>
                <span>
                  <strong>{customer.name}</strong>
                  <small>{customer.email || customer.document || '—'}</small>
                </span>
              </Link>
            </td>
            <td>{customer.phone ?? '—'}</td>
            <td>{date(customer.createdAt, timezone)}</td>
            <td>
              <StatusBadge
                status={customer.archivedAt ? 'INACTIVE' : 'ACTIVE'}
                label={customer.archivedAt ? 'Arquivado' : 'Ativo'}
              />
            </td>
            <td>
              <div className="row-actions">
                <Link
                  className="icon-button"
                  to={`/clientes/${customer.id}`}
                  aria-label={`Ver ${customer.name}`}
                >
                  <ArrowUpRight size={17} />
                </Link>
                <IconButton label={`Editar ${customer.name}`} onClick={() => setEditing(customer)}>
                  <Pencil size={16} />
                </IconButton>
                {customer.archivedAt ? (
                  <IconButton
                    label={`Restaurar ${customer.name}`}
                    onClick={() => setRestoring(customer)}
                  >
                    <RotateCcw size={16} />
                  </IconButton>
                ) : (
                  <IconButton label={`Arquivar ${customer.name}`} onClick={() => setArchiving(customer)}>
                    <Archive size={16} />
                  </IconButton>
                )}
              </div>
            </td>
          </tr>
        )}
      </Collection>
      {editing && (
        <CustomerForm
          customer={editing === true ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void cache.invalidateQueries({ queryKey: ['/customers'] })
            setToast(editing === true ? 'Cliente cadastrado.' : 'Cliente atualizado.')
          }}
        />
      )}
      {archiving && (
        <ConfirmAction
          title="Arquivar cliente"
          description={`${archiving.name} será arquivado. As ordens existentes continuarão disponíveis no histórico.`}
          label="Arquivar"
          onClose={() => setArchiving(null)}
          action={async () => {
            await api(`/customers/${archiving.id}`, { method: 'DELETE' })
            await cache.invalidateQueries({ queryKey: ['/customers'] })
            setToast('Cliente arquivado.')
          }}
        />
      )}
      {restoring && (
        <ConfirmAction
          title="Restaurar cliente"
          description={`${restoring.name} voltará à lista de clientes ativos.`}
          label="Restaurar"
          variant="primary"
          onClose={() => setRestoring(null)}
          action={async () => {
            await api(`/customers/${restoring.id}`, { method: 'PATCH', body: { archived: false } })
            await cache.invalidateQueries({ queryKey: ['/customers'] })
            setToast('Cliente restaurado.')
          }}
        />
      )}
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </>
  )
}
