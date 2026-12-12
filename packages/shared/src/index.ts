export const MIN_PASSWORD_LENGTH = 8

export const roles = ['ADMIN', 'ATTENDANT', 'TECHNICIAN'] as const
export type RoleName = (typeof roles)[number]

export const roleLabels: Record<RoleName, string> = {
  ADMIN: 'Administrador',
  ATTENDANT: 'Atendente',
  TECHNICIAN: 'Técnico',
}

export const orderStatuses = [
  'OPEN',
  'DIAGNOSIS',
  'AWAITING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'AWAITING_PARTS',
  'COMPLETED',
  'DELIVERED',
  'CANCELED',
] as const
export type OrderStatus = (typeof orderStatuses)[number]

export const statusLabels: Record<OrderStatus, string> = {
  OPEN: 'Aberta',
  DIAGNOSIS: 'Em diagnóstico',
  AWAITING_APPROVAL: 'Aguardando aprovação',
  APPROVED: 'Aprovada',
  IN_PROGRESS: 'Em execução',
  AWAITING_PARTS: 'Aguardando peças',
  COMPLETED: 'Concluída',
  DELIVERED: 'Entregue',
  CANCELED: 'Cancelada',
}

export const priorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const
export type Priority = (typeof priorities)[number]
export const priorityLabels: Record<Priority, string> = {
  LOW: 'Baixa',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
}

export const financialStatuses = ['PENDING', 'PARTIAL', 'PAID'] as const
export type FinancialStatus = (typeof financialStatuses)[number]
export const financialLabels: Record<FinancialStatus, string> = {
  PENDING: 'Pendente',
  PARTIAL: 'Parcialmente pago',
  PAID: 'Pago',
}

export const paymentMethods = ['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER'] as const
export type PaymentMethod = (typeof paymentMethods)[number]
export const paymentLabels: Record<PaymentMethod, string> = {
  CASH: 'Dinheiro',
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  TRANSFER: 'Transferência',
}

export interface SessionUser {
  id: string
  name: string
  email: string
  role: RoleName
  permissions: string[]
  active: boolean
}

export interface SessionPayload {
  user: SessionUser | null
  csrfToken: string
}

export interface Pagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface ApiResponse<T> {
  data: T
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: Pagination
}

export interface ApiErrorPayload {
  error: { code: string; message: string; details?: unknown }
}

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo'
