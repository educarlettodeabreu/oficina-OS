// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataState, Pager, StatusBadge } from '../../apps/web/src/components/ui'

afterEach(cleanup)

describe('componentes compartilhados', () => {
  it('identifica a paginação e desabilita o retorno na primeira página', async () => {
    const onPage = vi.fn()
    render(<Pager meta={{ page: 1, pageSize: 10, total: 21, totalPages: 3 }} onPage={onPage} />)
    const pager = within(screen.getByRole('navigation', { name: 'Paginação' }))
    expect(pager.getByText('1–10 de 21')).toBeVisible()
    expect(pager.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
    await userEvent.click(pager.getByRole('button', { name: 'Próxima página' }))
    expect(onPage).toHaveBeenCalledOnce()
    expect(onPage).toHaveBeenCalledWith(2)
  })

  it('indica carregamento, oferece nova tentativa após erro e mostra o estado vazio', async () => {
    const retry = vi.fn()
    const view = render(
      <DataState loading>
        <p>Ordens carregadas</p>
      </DataState>,
    )
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeVisible()
    expect(screen.queryByText('Ordens carregadas')).toBeNull()
    view.rerender(<DataState error={new Error('Falha de rede')} onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Erro ao carregar os dados')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(retry).toHaveBeenCalledOnce()
    view.rerender(<DataState empty emptyTitle="Nenhuma ordem neste período" />)
    expect(screen.getByText('Nenhuma ordem neste período')).toBeVisible()
  })

  it('exibe o nome em português para uma ordem cancelada', () => {
    render(<StatusBadge status="CANCELED" />)
    expect(screen.getByText('Cancelada')).toBeVisible()
  })
})
