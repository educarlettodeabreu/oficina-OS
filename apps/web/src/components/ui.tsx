import { AlertCircle, ArrowLeft, ArrowRight, Check, ChevronDown, Inbox, X } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { type PageInfo } from '../lib/api'
import { errorMessage, financialLabels, priorityLabels, statusLabels } from '../lib/format'

export function Button({
  children,
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
}) {
  return (
    <button type="button" className={`button ${variant} ${className}`} {...props}>
      {children}
    </button>
  )
}

export function IconButton({
  label,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`icon-button ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: string
  description?: string
  eyebrow?: string
  actions?: ReactNode
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

const colors: Record<string, string> = {
  OPEN: 'blue',
  DIAGNOSIS: 'violet',
  AWAITING_APPROVAL: 'amber',
  APPROVED: 'teal',
  IN_PROGRESS: 'blue',
  AWAITING_PARTS: 'amber',
  COMPLETED: 'green',
  DELIVERED: 'green',
  CANCELED: 'red',
  LOW: 'gray',
  NORMAL: 'gray',
  MEDIUM: 'gray',
  HIGH: 'amber',
  URGENT: 'red',
  PENDING: 'amber',
  PARTIAL: 'blue',
  PAID: 'green',
  ACTIVE: 'green',
  INACTIVE: 'gray',
}

export function StatusBadge({
  status,
  label,
  dot = true,
}: {
  status: string
  label?: string
  dot?: boolean
}) {
  return (
    <span className={`badge badge-${colors[status] ?? 'gray'}`}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {label ?? statusLabels[status] ?? priorityLabels[status] ?? financialLabels[status] ?? status}
    </span>
  )
}

export function DataState({
  loading,
  error,
  empty,
  children,
  onRetry,
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription = 'Os registros disponíveis serão exibidos aqui.',
}: {
  loading?: boolean
  error?: unknown
  empty?: boolean
  children?: ReactNode
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
}) {
  if (loading) return <Skeleton />
  if (error) {
    return (
      <div className="data-state" role="alert">
        <AlertCircle size={24} />
        <strong>Erro ao carregar os dados</strong>
        <p>{errorMessage(error)}</p>
        {onRetry && <Button onClick={onRetry}>Tentar novamente</Button>}
      </div>
    )
  }
  if (empty) {
    return (
      <div className="data-state">
        <Inbox size={25} />
        <strong>{emptyTitle}</strong>
        <p>{emptyDescription}</p>
      </div>
    )
  }
  return children
}

export function Skeleton() {
  return (
    <div className="skeleton-group" role="status" aria-label="Carregando">
      <div />
      <div />
      <div />
      <div />
    </div>
  )
}

export function Pager({ meta, onPage }: { meta?: PageInfo; onPage: (page: number) => void }) {
  if (!meta || meta.total === 0) return null
  const pages = meta.totalPages ?? Math.ceil(meta.total / meta.pageSize)
  const first = (meta.page - 1) * meta.pageSize + 1
  const last = Math.min(meta.page * meta.pageSize, meta.total)
  return (
    <nav className="pager" aria-label="Paginação">
      <span>
        {first}–{last} de {meta.total}
      </span>
      <div>
        <IconButton
          label="Página anterior"
          disabled={meta.page <= 1}
          onClick={() => onPage(meta.page - 1)}
        >
          <ArrowLeft size={16} />
        </IconButton>
        <span>
          Página {meta.page} de {pages}
        </span>
        <IconButton
          label="Próxima página"
          disabled={meta.page >= pages}
          onClick={() => onPage(meta.page + 1)}
        >
          <ArrowRight size={16} />
        </IconButton>
      </div>
    </nav>
  )
}

export function Section({
  title,
  description,
  children,
  actions,
  className = '',
}: {
  title?: string
  description?: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <section className={`card ${className}`}>
      {(title || description || actions) && (
        <header className="section-header">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function Modal({
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const previouslyFocused = useRef<Element | null>(document.activeElement)
  useEffect(() => {
    const current = dialog.current
    const previous = previouslyFocused.current
    current?.showModal()
    return () => {
      current?.close()
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className={`modal ${wide ? 'modal-wide' : ''}`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal-content">
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <IconButton label="Fechar diálogo" onClick={onClose}>
            <X size={19} />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

export function FormField({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string
  name: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <small>{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </div>
  )
}

export function SelectIcon() {
  return <ChevronDown aria-hidden="true" size={15} className="select-icon" />
}

export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div className="notice error" role="alert">
      <AlertCircle size={17} /> <span>{errorMessage(error)}</span>
    </div>
  )
}

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="toast" role="status">
      <Check size={18} />
      <span>{message}</span>
      <IconButton label="Dispensar notificação" onClick={onClose}>
        <X size={16} />
      </IconButton>
    </div>
  )
}
