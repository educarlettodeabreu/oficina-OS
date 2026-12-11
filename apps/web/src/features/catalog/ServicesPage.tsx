import { useQueryClient } from '@tanstack/react-query'
import { Archive, FolderOpen, Pencil, Plus, Wrench } from 'lucide-react'
import { useState } from 'react'
import ConfirmAction from '../../components/ConfirmAction'
import {
  Collection,
  FilterSelect,
  Picklist,
  SearchBox,
  useCollection,
} from '../../components/collection'
import { Button, IconButton, PageHeader, StatusBadge, Toast } from '../../components/ui'
import { api } from '../../lib/api'
import type { Category, Service } from '../../lib/entities'
import { money } from '../../lib/format'
import { useAuth } from '../auth/auth'
import { CategoryForm, ServiceForm } from './ServiceForm'

export default function ServicesPage() {
  const cache = useQueryClient()
  const { user } = useAuth()
  const admin = user?.role === 'ADMIN'
  const [tab, setTab] = useState<'services' | 'categories'>('services')
  const [active, setActive] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const services = useCollection<Service>('/services', { active, categoryId })
  const categories = useCollection<Category>('/categories', { active })
  const [serviceEdit, setServiceEdit] = useState<Service | true | null>(null)
  const [categoryEdit, setCategoryEdit] = useState<Category | true | null>(null)
  const [archiving, setArchiving] = useState<{
    id: string
    name: string
    type: 'services' | 'categories'
  } | null>(null)
  const [toast, setToast] = useState('')
  const refresh = (message: string) => {
    void cache.invalidateQueries({ queryKey: ['/services'] })
    void cache.invalidateQueries({ queryKey: ['/categories'] })
    setToast(message)
  }
  const statusFilter = (
    <FilterSelect
      label="Situação do cadastro"
      value={active}
      onChange={(value) => {
        setActive(value)
        services.setPage(1)
        categories.setPage(1)
      }}
    >
      <option value="">Todas as situações</option>
      <option value="true">Ativos</option>
      <option value="false">Inativos</option>
    </FilterSelect>
  )

  return (
    <>
      <PageHeader
        title="Serviços"
        description="Consulte o catálogo de serviços e organize os preços de referência."
        actions={
          admin && (
            <Button
              variant="primary"
              onClick={() => (tab === 'services' ? setServiceEdit(true) : setCategoryEdit(true))}
            >
              <Plus size={18} />
              {tab === 'services' ? 'Novo serviço' : 'Nova categoria'}
            </Button>
          )
        }
      />
      <div className="tabs" role="group" aria-label="Catálogo">
        <button type="button" aria-pressed={tab === 'services'} onClick={() => setTab('services')}>
          <Wrench size={17} /> Serviços
        </button>
        <button type="button" aria-pressed={tab === 'categories'} onClick={() => setTab('categories')}>
          <FolderOpen size={17} /> Categorias
        </button>
      </div>
      {tab === 'services' ? (
        <Collection
          resource={services}
          headers={[
            'Serviço',
            'Categoria',
            'Preço padrão',
            'Tempo estimado',
            'Situação',
            ...(admin ? ['Ações'] : []),
          ]}
          emptyTitle="Nenhum serviço encontrado"
          toolbar={
            <>
              <SearchBox
                value={services.search}
                onChange={services.setSearch}
                placeholder="Buscar serviços"
                label="Pesquisar serviços"
              />
              <div className="toolbar-field">
                <label className="sr-only" htmlFor="service-category-filter">
                  Filtrar por categoria
                </label>
                <Picklist<Category>
                  id="service-category-filter"
                  placeholder="Todas as categorias"
                  path="/categories"
                  value={categoryId}
                  onChange={(next) => {
                    setCategoryId(next)
                    services.setPage(1)
                  }}
                  format={(item) => item.name}
                />
              </div>
              {statusFilter}
            </>
          }
        >
          {(service) => (
            <tr key={service.id}>
              <td>
                <strong>{service.name}</strong>
                {service.description && <small className="table-note">{service.description}</small>}
              </td>
              <td>{service.category?.name ?? '—'}</td>
              <td>{money(service.price)}</td>
              <td>{service.estimatedMinutes ? `${service.estimatedMinutes} min` : '—'}</td>
              <td>
                <StatusBadge
                  status={service.active ? 'ACTIVE' : 'INACTIVE'}
                  label={service.active ? 'Ativo' : 'Inativo'}
                />
              </td>
              {admin && (
                <td>
                  <div className="row-actions">
                    <IconButton label={`Editar ${service.name}`} onClick={() => setServiceEdit(service)}>
                      <Pencil size={16} />
                    </IconButton>
                    {service.active && (
                      <IconButton
                        label={`Desativar ${service.name}`}
                        onClick={() => setArchiving({ ...service, type: 'services' })}
                      >
                        <Archive size={16} />
                      </IconButton>
                    )}
                  </div>
                </td>
              )}
            </tr>
          )}
        </Collection>
      ) : (
        <Collection
          resource={categories}
          headers={['Categoria', 'Descrição', 'Situação', ...(admin ? ['Ações'] : [])]}
          emptyTitle="Nenhuma categoria encontrada"
          toolbar={
            <>
              <SearchBox
                value={categories.search}
                onChange={categories.setSearch}
                placeholder="Buscar categorias"
                label="Pesquisar categorias"
              />
              {statusFilter}
            </>
          }
        >
          {(category) => (
            <tr key={category.id}>
              <td>
                <strong>{category.name}</strong>
              </td>
              <td>{category.description ?? '—'}</td>
              <td>
                <StatusBadge
                  status={category.active ? 'ACTIVE' : 'INACTIVE'}
                  label={category.active ? 'Ativa' : 'Inativa'}
                />
              </td>
              {admin && (
                <td>
                  <div className="row-actions">
                    <IconButton
                      label={`Editar ${category.name}`}
                      onClick={() => setCategoryEdit(category)}
                    >
                      <Pencil size={16} />
                    </IconButton>
                    {category.active && (
                      <IconButton
                        label={`Desativar ${category.name}`}
                        onClick={() => setArchiving({ ...category, type: 'categories' })}
                      >
                        <Archive size={16} />
                      </IconButton>
                    )}
                  </div>
                </td>
              )}
            </tr>
          )}
        </Collection>
      )}
      {serviceEdit && (
        <ServiceForm
          service={serviceEdit === true ? undefined : serviceEdit}
          onClose={() => setServiceEdit(null)}
          onSaved={() => refresh('Serviço salvo.')}
        />
      )}
      {categoryEdit && (
        <CategoryForm
          category={categoryEdit === true ? undefined : categoryEdit}
          onClose={() => setCategoryEdit(null)}
          onSaved={() => refresh('Categoria salva.')}
        />
      )}
      {archiving && (
        <ConfirmAction
          title="Desativar cadastro"
          description={`O cadastro de ${archiving.name} será desativado para novos usos.`}
          label="Desativar"
          onClose={() => setArchiving(null)}
          action={async () => {
            await api(`/${archiving.type}/${archiving.id}`, { method: 'DELETE' })
            refresh('Cadastro desativado.')
          }}
        />
      )}
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </>
  )
}
