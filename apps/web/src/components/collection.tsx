import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { apiPage, query } from '../lib/api'
import { useDebounce } from '../lib/useDebounce'
import { DataState, Pager } from './ui'

export function useCollection<T>(
  path: string,
  filter: Record<string, string | number | boolean | undefined> = {},
  pageSize = 10,
) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sorting, setSorting] = useState('')
  const debounced = useDebounce(search)
  const [sortBy, sortDir] = sorting.split(':')
  const filters = { page, pageSize, search: debounced, sortBy, sortDir, ...filter }
  const result = useQuery({
    queryKey: [path, filters],
    queryFn: ({ signal }) => apiPage<T>(path + query(filters), { signal }),
  })
  return {
    ...result,
    page,
    setPage,
    search,
    sorting,
    setSearch(value: string) {
      setPage(1)
      setSearch(value)
    },
    setSorting(value: string) {
      setPage(1)
      setSorting(value)
    },
  }
}

export function SearchBox({
  value,
  onChange,
  placeholder = 'Pesquisar…',
  label = 'Pesquisar',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
}) {
  return (
    <div className="input-with-icon search-box">
      <Search size={18} aria-hidden="true" />
      <input
        className="control"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <select
      aria-label={label}
      className="control filter-select"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {children}
    </select>
  )
}

export function Collection<T>({
  resource,
  headers,
  children,
  toolbar,
  emptyTitle,
}: {
  resource: ReturnType<typeof useCollection<T>>
  headers: string[]
  children: (item: T) => ReactNode
  toolbar?: ReactNode
  emptyTitle?: string
}) {
  return (
    <div className="card collection">
      {toolbar && <div className="toolbar">{toolbar}</div>}
      <DataState
        loading={resource.isPending}
        error={resource.error}
        empty={!resource.data?.data.length}
        emptyTitle={emptyTitle}
        onRetry={() => void resource.refetch()}
      >
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {headers.map((header) => (
                  <th scope="col" key={header}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{resource.data?.data.map(children)}</tbody>
          </table>
        </div>
        <Pager meta={resource.data?.meta} onPage={resource.setPage} />
      </DataState>
    </div>
  )
}

export function Picklist<T extends { id: string }>({
  id,
  path,
  value,
  onChange,
  format,
  params = {},
  disabled = false,
  fixed,
  placeholder = 'Selecione',
}: {
  id: string
  path: string
  value: string
  onChange: (value: string) => void
  format: (item: T) => string
  params?: Record<string, string | boolean>
  disabled?: boolean
  placeholder?: string
  fixed?: { id: string; label: string }
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<{ id: string; label: string }>()
  const filters = { pageSize: 50, search: useDebounce(search), ...params }
  const result = useQuery({
    queryKey: [path, filters],
    queryFn: ({ signal }) => apiPage<T>(path + query(filters), { signal }),
    enabled: !disabled,
  })
  const options = result.data?.data.map((item) => ({ id: item.id, label: format(item) })) ?? []
  const fallback = fixed?.id === value ? fixed : selected?.id === value ? selected : undefined
  if (fallback && !options.some(({ id: itemId }) => itemId === value)) options.unshift(fallback)
  return (
    <div className="picklist">
      {(search || (result.data?.meta.total ?? 0) > options.length) && (
        <input
          className="control picklist-search"
          type="search"
          aria-label={`Pesquisar opções de ${id}`}
          placeholder="Pesquisar opções…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          disabled={disabled}
        />
      )}
      <select
        id={id}
        className="control"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const chosen = options.find((item) => item.id === event.target.value)
          setSelected(chosen)
          onChange(event.target.value)
        }}
      >
        <option value="">{result.isFetching ? 'Carregando…' : placeholder}</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      {result.isError && (
        <small className="field-error">
          As opções não puderam ser carregadas.{' '}
          <button className="plain-link" type="button" onClick={() => void result.refetch()}>
            Tentar novamente
          </button>
        </small>
      )}
    </div>
  )
}
