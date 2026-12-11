import { CalendarDays, ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '../../components/ui'
import type { DatePeriod } from './types'

type Preset = 'month' | '30' | '90' | '6m' | '12m' | 'custom'

const presets: { id: Preset; name: string }[] = [
  { id: 'month', name: 'Este mês' },
  { id: '30', name: 'Últimos 30 dias' },
  { id: '90', name: 'Últimos 90 dias' },
  { id: '6m', name: 'Últimos 6 meses' },
  { id: '12m', name: 'Últimos 12 meses' },
  { id: 'custom', name: 'Personalizado' },
]

function localToday(zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const source = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${source.year}-${source.month}-${source.day}`
}

function rangeForPreset(preset: Exclude<Preset, 'custom'>, timezone: string): DatePeriod {
  const end = localToday(timezone)
  const date = new Date(end + 'T12:00:00Z')
  if (preset === '30' || preset === '90') {
    date.setUTCDate(date.getUTCDate() - Number(preset) + 1)
  } else {
    date.setUTCDate(1)
    const back = preset === 'month' ? 0 : preset === '6m' ? 5 : 11
    date.setUTCMonth(date.getUTCMonth() - back)
  }
  return { start: date.toISOString().slice(0, 10), end }
}

export function usePeriod(timezone: string, initial: Exclude<Preset, 'custom'>) {
  const [preset, setPreset] = useState<Preset>(initial)
  const [applied, setApplied] = useState<DatePeriod>()
  const current =
    preset === 'custom'
      ? (applied ?? rangeForPreset(initial, timezone))
      : rangeForPreset(preset, timezone)
  return { current, preset, setPreset, setApplied }
}

export function PeriodPicker({ current, preset, setPreset, setApplied }: ReturnType<typeof usePeriod>) {
  const id = useId()
  const [draft, setDraft] = useState(current)
  const [expanded, setExpanded] = useState(false)
  const badRange = !draft.start || !draft.end || draft.start > draft.end
  const dateLabel = (date: string) => date.split('-').reverse().join('/')
  return (
    <div className="insight-period">
      <div className="insight-period-select">
        <CalendarDays size={16} aria-hidden="true" />
        <select
          className="control"
          aria-label="Período"
          value={preset}
          onChange={(event) => {
            const next = event.target.value as Preset
            if (next === 'custom') {
              setDraft(current)
              setApplied(current)
            }
            setExpanded(next === 'custom')
            setPreset(next)
          }}
        >
          {presets.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </div>
      {preset === 'custom' && (
        <button
          type="button"
          className="insight-custom-toggle"
          aria-controls={id + '-range'}
          aria-expanded={expanded}
          onClick={() => {
            setDraft(current)
            setExpanded(!expanded)
          }}
        >
          {dateLabel(current.start)} – {dateLabel(current.end)}
        </button>
      )}
      {preset === 'custom' && expanded && (
        <form
          id={id + '-range'}
          className="insight-custom-range"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setExpanded(false)
          }}
          onSubmit={(event) => {
            event.preventDefault()
            if (!badRange) {
              setApplied(draft)
              setExpanded(false)
            }
          }}
        >
          <label htmlFor={id + '-start'}>
            Início
            <input
              id={id + '-start'}
              className="control"
              type="date"
              required
              value={draft.start}
              onChange={(event) => setDraft({ ...draft, start: event.target.value })}
            />
          </label>
          <label htmlFor={id + '-end'}>
            Fim
            <input
              id={id + '-end'}
              className="control"
              type="date"
              required
              value={draft.end}
              onChange={(event) => setDraft({ ...draft, end: event.target.value })}
            />
          </label>
          <Button type="submit" disabled={badRange}>
            Aplicar
          </Button>
        </form>
      )}
    </div>
  )
}
