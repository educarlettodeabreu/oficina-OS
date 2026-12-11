import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Skeleton } from './components/ui'
import AppLayout, { Access } from './layouts/AppLayout'
import { MessagePage } from './layouts/MessagePage'
import './styles.css'

const LoginPage = lazy(() => import('./features/auth/LoginPage'))
const DashboardPage = lazy(() =>
  import('./features/insights/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const FinancePage = lazy(() =>
  import('./features/insights/FinancePage').then((module) => ({ default: module.FinancePage })),
)
const ReportsPage = lazy(() =>
  import('./features/insights/ReportsPage').then((module) => ({ default: module.ReportsPage })),
)
const CustomersPage = lazy(() => import('./features/catalog/CustomersPage'))
const CustomerPage = lazy(() => import('./features/catalog/CustomerPage'))
const EquipmentPage = lazy(() => import('./features/catalog/EquipmentPage'))
const EquipmentDetailPage = lazy(() => import('./features/catalog/EquipmentDetailPage'))
const ServicesPage = lazy(() => import('./features/catalog/ServicesPage'))
const OrdersPage = lazy(() => import('./features/orders/OrdersPage'))
const CreateOrderPage = lazy(() => import('./features/orders/CreateOrderPage'))
const OrderPage = lazy(() => import('./features/orders/OrderPage'))
const UsersPage = lazy(() => import('./features/admin/UsersPage'))
const SettingsPage = lazy(() => import('./features/admin/SettingsPage'))
const ProfilePage = lazy(() => import('./features/admin/ProfilePage'))

const cache = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: false } } })
window.addEventListener('oficina:session-expired', () => {
  cache.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'session' })
  void cache.invalidateQueries({ queryKey: ['session'] })
})
document.documentElement.dataset.theme =
  localStorage.getItem('oficina-theme') === 'dark' ? 'dark' : 'light'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cache}>
      <BrowserRouter>
        <Suspense fallback={<Skeleton />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="ordens" element={<OrdersPage />} />
              <Route path="ordens/:id" element={<OrderPage />} />
              <Route path="perfil" element={<ProfilePage />} />
              <Route path="sem-acesso" element={<MessagePage unauthorized />} />
              <Route element={<Access roles={['ADMIN', 'ATTENDANT']} />}>
                <Route path="ordens/nova" element={<CreateOrderPage />} />
                <Route path="clientes" element={<CustomersPage />} />
                <Route path="clientes/:id" element={<CustomerPage />} />
                <Route path="equipamentos" element={<EquipmentPage />} />
                <Route path="equipamentos/:id" element={<EquipmentDetailPage />} />
                <Route path="servicos" element={<ServicesPage />} />
                <Route path="relatorios" element={<ReportsPage />} />
              </Route>
              <Route element={<Access roles={['ADMIN']} />}>
                <Route path="financeiro" element={<FinancePage />} />
                <Route path="usuarios" element={<UsersPage />} />
                <Route path="configuracoes" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<MessagePage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
