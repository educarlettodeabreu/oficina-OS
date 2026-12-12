import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { ClipboardList, Pencil, Plus, ShieldCheck, UserRoundCheck, UserRoundX } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { MIN_PASSWORD_LENGTH, roles, roleLabels, type SessionUser } from '@ordem/shared'
import { Collection, FilterSelect, SearchBox, useCollection } from '../../components/collection'
import ConfirmAction from '../../components/ConfirmAction'
import {
  Button,
  ErrorNotice,
  FormField,
  IconButton,
  Modal,
  PageHeader,
  StatusBadge,
  Toast,
} from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime } from '../../lib/format'
import { useAuth } from '../auth/auth'
import { emailField, passwordField } from './forms'

type User = SessionUser & { createdAt: string }
type AuditLog = {
  id: string
  action: string
  entity: string
  actor?: { name: string } | null
  createdAt: string
}

const actionLabels: Record<string, string> = {
  LOGIN: 'Entrou no sistema',
  LOGIN_FAILED: 'Tentativa de login recusada',
  LOGOUT: 'Saiu do sistema',
  PASSWORD_CHANGED: 'Senha alterada',
  USER_CREATED: 'Usuário criado',
  USER_UPDATED: 'Usuário atualizado',
  SETTINGS_UPDATED: 'Configurações atualizadas',
  CUSTOMER_CREATED: 'Cliente cadastrado',
  CUSTOMER_UPDATED: 'Cliente atualizado',
  CUSTOMER_ARCHIVED: 'Cliente arquivado',
  EQUIPMENT_CREATED: 'Equipamento cadastrado',
  EQUIPMENT_UPDATED: 'Equipamento atualizado',
  SERVICE_CREATED: 'Serviço cadastrado',
  SERVICE_UPDATED: 'Serviço atualizado',
  SERVICE_DEACTIVATED: 'Serviço desativado',
  CATEGORY_CREATED: 'Categoria cadastrada',
  CATEGORY_UPDATED: 'Categoria atualizada',
  CATEGORY_DEACTIVATED: 'Categoria desativada',
  ORDER_CREATED: 'Ordem aberta',
  ORDER_UPDATED: 'Ordem atualizada',
  ORDER_STATUS_CHANGED: 'Status da ordem alterado',
  PAYMENT_RECORDED: 'Pagamento registrado',
  PAYMENT_CREATED: 'Pagamento registrado',
}
const entityLabels: Record<string, string> = {
  AUTH: 'Sessão',
  USER: 'Usuário',
  COMPANY: 'Empresa',
  CUSTOMER: 'Cliente',
  EQUIPMENT: 'Equipamento',
  SERVICE: 'Serviço',
  CATEGORY: 'Categoria',
  ORDER: 'Ordem de serviço',
  PAYMENT: 'Pagamento',
}

const fields = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(160),
  email: emailField,
  role: z.enum(roles),
  password: z.string(),
})

function UserForm({
  user,
  self,
  onClose,
  onSaved,
}: {
  user?: User
  self: boolean
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const [error, setError] = useState<unknown>()
  const schema = user ? fields : fields.extend({ password: passwordField })
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof fields>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      role: user?.role ?? 'ATTENDANT',
      password: '',
    },
  })

  return (
    <Modal
      title={user ? 'Editar usuário' : 'Novo usuário'}
      description="Gerencie o acesso da equipe à Oficina OS."
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={handleSubmit(async ({ password, ...values }) => {
          setError(undefined)
          try {
            await api(user ? '/users/' + user.id : '/users', {
              method: user ? 'PATCH' : 'POST',
              body: user ? (self ? { ...values, role: user.role } : values) : { ...values, password },
            })
            await onSaved(user ? 'Usuário atualizado.' : 'Usuário cadastrado.')
            onClose()
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Nome" name="user-name" error={errors.name?.message}>
              <input autoComplete="name" className="control" id="user-name" {...register('name')} />
            </FormField>
          </div>
          <FormField label="E-mail" name="user-email" error={errors.email?.message}>
            <input
              type="email"
              autoComplete="email"
              className="control"
              id="user-email"
              {...register('email')}
            />
          </FormField>
          <FormField label="Perfil" name="user-role" error={errors.role?.message}>
            <select id="user-role" className="control" {...register('role')} disabled={self}>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          </FormField>
          {!user && (
            <div className="full-width">
              <FormField
                label="Senha inicial"
                name="user-password"
                error={errors.password?.message}
                hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.`}
              >
                <input
                  type="password"
                  autoComplete="new-password"
                  className="control"
                  id="user-password"
                  {...register('password')}
                />
              </FormField>
            </div>
          )}
          <div className="full-width">
            <ErrorNotice error={error} />
          </div>
        </div>
        <footer className="form-actions">
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar usuário'}
          </Button>
        </footer>
      </form>
    </Modal>
  )
}

function AuditCollection() {
  const { timezone } = useAuth()
  const [entity, setEntity] = useState('')
  const resource = useCollection<AuditLog>('/audit', { entity })
  return (
    <Collection
      resource={resource}
      headers={['Evento', 'Área', 'Responsável', 'Data e hora']}
      emptyTitle="Nenhum evento de auditoria"
      toolbar={
        <FilterSelect
          label="Área do sistema"
          value={entity}
          onChange={(value) => {
            resource.setPage(1)
            setEntity(value)
          }}
        >
          <option value="">Todas as áreas</option>
          {Object.entries(entityLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </FilterSelect>
      }
    >
      {(item) => (
        <tr key={item.id}>
          <td>
            <strong>
              {actionLabels[item.action] ??
                actionLabels[item.entity + '_' + item.action] ??
                'Alteração registrada'}
            </strong>
          </td>
          <td>{entityLabels[item.entity] ?? 'Registro'}</td>
          <td>{item.actor?.name ?? 'Sistema'}</td>
          <td>{dateTime(item.createdAt, timezone)}</td>
        </tr>
      )}
    </Collection>
  )
}

function UsersCollection() {
  const cache = useQueryClient()
  const { user } = useAuth()
  const [role, setRole] = useState('')
  const [active, setActive] = useState('')
  const [editing, setEditing] = useState<User | 'new'>()
  const [confirm, setConfirm] = useState<User>()
  const [message, setMessage] = useState('')
  const resource = useCollection<User>('/users', { role, active })
  async function refresh(text: string) {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['/users'] }),
      cache.invalidateQueries({ queryKey: ['/audit'] }),
    ])
    setMessage(text)
  }

  return (
    <>
      <div className="page-actions mb-3">
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus size={17} /> Novo usuário
        </Button>
      </div>
      <Collection
        resource={resource}
        headers={['Usuário', 'Perfil', 'Situação', 'Ações']}
        emptyTitle="Nenhum usuário encontrado"
        toolbar={
          <>
            <SearchBox
              label="Pesquisar usuários"
              placeholder="Nome ou e-mail"
              value={resource.search}
              onChange={resource.setSearch}
            />
            <FilterSelect
              label="Filtrar por perfil"
              value={role}
              onChange={(value) => {
                setRole(value)
                resource.setPage(1)
              }}
            >
              <option value="">Todos os perfis</option>
              {roles.map((value) => (
                <option key={value} value={value}>
                  {roleLabels[value]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Filtrar por situação"
              value={active}
              onChange={(value) => {
                setActive(value)
                resource.setPage(1)
              }}
            >
              <option value="">Todas as situações</option>
              <option value="true">Ativos</option>
              <option value="false">Inativos</option>
            </FilterSelect>
          </>
        }
      >
        {(item) => (
          <tr key={item.id}>
            <td>
              <div className="cell-stack">
                <strong>{item.name}</strong>
                <span>{item.email}</span>
              </div>
            </td>
            <td>{roleLabels[item.role]}</td>
            <td>
              <StatusBadge
                status={item.active ? 'ACTIVE' : 'INACTIVE'}
                label={item.active ? 'Ativo' : 'Inativo'}
              />
            </td>
            <td>
              <div className="flex gap-1">
                <IconButton label={'Editar ' + item.name} onClick={() => setEditing(item)}>
                  <Pencil size={16} />
                </IconButton>
                {item.id !== user?.id && (
                  <IconButton
                    label={(item.active ? 'Desativar ' : 'Ativar ') + item.name}
                    onClick={() => setConfirm(item)}
                  >
                    {item.active ? <UserRoundX size={17} /> : <UserRoundCheck size={17} />}
                  </IconButton>
                )}
              </div>
            </td>
          </tr>
        )}
      </Collection>
      {editing && (
        <UserForm
          user={editing === 'new' ? undefined : editing}
          self={editing !== 'new' && editing.id === user?.id}
          onClose={() => setEditing(undefined)}
          onSaved={refresh}
        />
      )}
      {confirm && (
        <ConfirmAction
          title={confirm.active ? 'Desativar usuário' : 'Ativar usuário'}
          label={confirm.active ? 'Desativar' : 'Ativar'}
          description={
            confirm.active
              ? 'O acesso de ' + confirm.name + ' será encerrado e as sessões ativas serão invalidadas.'
              : confirm.name + ' poderá entrar no sistema novamente.'
          }
          onClose={() => setConfirm(undefined)}
          action={async () => {
            await api('/users/' + confirm.id, { method: 'PATCH', body: { active: !confirm.active } })
            await refresh(confirm.active ? 'Usuário desativado.' : 'Usuário ativado.')
          }}
        />
      )}
      {message && <Toast message={message} onClose={() => setMessage('')} />}
    </>
  )
}

export default function UsersPage() {
  const [section, setSection] = useState<'users' | 'audit'>('users')
  return (
    <>
      <PageHeader
        title="Usuários"
        description="Controle os acessos da equipe e consulte os eventos do sistema."
      />
      <div className="tabs mb-5" aria-label="Administração de acesso">
        <Button
          variant={section === 'users' ? 'primary' : 'ghost'}
          aria-pressed={section === 'users'}
          onClick={() => setSection('users')}
        >
          <ShieldCheck size={16} /> Equipe
        </Button>
        <Button
          variant={section === 'audit' ? 'primary' : 'ghost'}
          aria-pressed={section === 'audit'}
          onClick={() => setSection('audit')}
        >
          <ClipboardList size={16} /> Auditoria
        </Button>
      </div>
      {section === 'users' ? <UsersCollection /> : <AuditCollection />}
    </>
  )
}
