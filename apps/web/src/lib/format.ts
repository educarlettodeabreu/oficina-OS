import * as labels from '@ordem/shared'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const defaultTimezone = labels.DEFAULT_TIMEZONE

export function money(value: string | number | null | undefined) {
  return currency.format(Number(value ?? 0))
}

export function date(value: string | null | undefined, zone = defaultTimezone) {
  return value ? new Intl.DateTimeFormat('pt-BR', { timeZone: zone }).format(new Date(value)) : '—'
}

export function dateTime(value: string | null | undefined, zone = defaultTimezone) {
  return value
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: zone,
      }).format(new Date(value))
    : '—'
}

export const statusLabels: Readonly<Record<string, string>> = labels.statusLabels
export const priorityLabels: Readonly<Record<string, string>> = labels.priorityLabels
export const roleLabels: Readonly<Record<string, string>> = labels.roleLabels
export const financialLabels: Readonly<Record<string, string>> = labels.financialLabels
export const paymentLabels: Readonly<Record<string, string>> = labels.paymentLabels

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
}

export function dateInput(value: string | null | undefined, timeZone = defaultTimezone) {
  if (!value) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(new Date(value))
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

export function timestampInZone(value: string, timeZone = defaultTimezone) {
  const target = Date.parse(value + ':00Z')
  let instant = target
  for (let attempt = 0; attempt < 4; attempt++) {
    const observed = dateInput(new Date(instant).toISOString(), timeZone)
    if (observed === value) return new Date(instant).toISOString()
    instant += target - Date.parse(observed + ':00Z')
  }
  throw new Error('O horário escolhido não está disponível no fuso da empresa.')
}
