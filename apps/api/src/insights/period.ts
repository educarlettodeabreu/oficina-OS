import { DEFAULT_TIMEZONE } from '@ordem/shared'
import { z } from 'zod'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'

const dayMs = 86_400_000

export const periodQuery = z.object({
  start: z.string().date().optional(),
  end: z.string().date().optional(),
})

export interface Bucket {
  key: string
  start: Date
  end: Date
}

export interface DateRange {
  start: string
  end: string
  from: Date
  until: Date
  zone: string
}

function calendarDate(timestamp: number | Date, formatter: Intl.DateTimeFormat) {
  const parts = formatter.formatToParts(timestamp)
  const field = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value
  return `${field('year')}-${field('month')}-${field('day')}`
}

function calendar(zone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function shiftDay(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * dayMs).toISOString().slice(0, 10)
}

function shiftMonth(day: string, months: number) {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString().slice(0, 10)
}

function startOfLocalDay(day: string, formatter: Intl.DateTimeFormat) {
  const guess = Date.parse(`${day}T00:00:00Z`)
  let low = guess - dayMs
  let high = guess + dayMs * 2
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (calendarDate(middle, formatter) < day) {
      low = middle
    } else {
      high = middle
    }
  }
  return new Date(high)
}

export function timeZoneRange(start?: string, end?: string, zone = DEFAULT_TIMEZONE) {
  const formatter = calendar(zone)
  return {
    gte: start ? startOfLocalDay(start, formatter) : undefined,
    lt: end ? startOfLocalDay(shiftDay(end, 1), formatter) : undefined,
  }
}

export async function getDateRange(input: z.infer<typeof periodQuery>, defaultMonths = 1) {
  const settings = await prisma.companySettings.findUnique({
    where: { id: 'company' },
    select: { timezone: true },
  })
  const zone = settings?.timezone ?? DEFAULT_TIMEZONE
  const formatter = calendar(zone)
  const end = input.end ?? calendarDate(Date.now(), formatter)
  const start = input.start ?? shiftMonth(end, 1 - defaultMonths)
  if (start < '1900-01-01' || end > '9998-12-31' || start > end) {
    throw new HttpError(400, 'Selecione um intervalo de datas válido.', 'INVALID_PERIOD')
  }
  return {
    start,
    end,
    from: startOfLocalDay(start, formatter),
    until: startOfLocalDay(shiftDay(end, 1), formatter),
    zone,
  }
}

export function dateBuckets(range: DateRange, group: 'month' | 'adaptive') {
  const formatter = calendar(range.zone)
  const buckets: Bucket[] = []
  const days = (Date.parse(range.end) - Date.parse(range.start)) / dayMs + 1
  const step = days <= 21 ? 1 : days <= 126 ? 7 : 0
  const months =
    (Number(range.end.slice(0, 4)) - Number(range.start.slice(0, 4))) * 12 +
    Number(range.end.slice(5, 7)) -
    Number(range.start.slice(5, 7)) +
    1
  const monthStep = months <= 24 ? 1 : Math.ceil(months / 24)
  const monthly = group === 'month' || !step
  for (let cursor = range.start; cursor <= range.end;) {
    const next = monthly ? shiftMonth(cursor, monthStep) : shiftDay(cursor, step)
    buckets.push({
      key: monthly ? cursor.slice(0, 7) : cursor,
      start: startOfLocalDay(cursor, formatter),
      end: next > range.end ? range.until : startOfLocalDay(next, formatter),
    })
    cursor = next
  }
  return buckets
}
