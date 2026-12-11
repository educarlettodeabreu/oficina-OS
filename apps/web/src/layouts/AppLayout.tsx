import {
  BriefcaseBusiness,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Settings,
  Sun,
  UsersRound,
  Wallet,
  ChartNoAxesCombined,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Button, ErrorNotice, IconButton, Skeleton } from '../components/ui'
import { useAuth, useSessionActions, type Role } from '../features/auth/auth'
import { Brand } from '../components/Brand'
import { initials, roleLabels } from '../lib/format'

const office: Role[] = ['ADMIN', 'ATTENDANT']
const admin: Role[] = ['ADMIN']
type NavItem = { path: string; text: string; icon: LucideIcon; roles?: Role[] }
const navigation: { name: string; items: NavItem[] }[] = [
  {
    name: 'Visão geral',
    items: [
      { path: '/', text: 'Dashboard', icon: LayoutDashboard },
      { path: '/ordens', text: 'Ordens de serviço', icon: ClipboardList },
    ],
  },
  {
    name: 'Operação',
    items: [
      { path: '/clientes', text: 'Clientes', icon: UsersRound, roles: office },
      { path: '/equipamentos', text: 'Equipamentos', icon: Monitor, roles: office },
      { path: '/servicos', text: 'Serviços', icon: Wrench, roles: office },
    ],
  },
  {
    name: 'Gestão',
    items: [
      { path: '/financeiro', text: 'Financeiro', icon: Wallet, roles: admin },
      { path: '/relatorios', text: 'Relatórios', icon: ChartNoAxesCombined, roles: office },
      { path: '/usuarios', text: 'Usuários', icon: CircleUserRound, roles: admin },
      { path: '/configuracoes', text: 'Configurações', icon: Settings, roles: admin },
    ],
  },
]

export function Access({ roles }: { roles: Role[] }) {
  const { user } = useAuth()
  return user && roles.includes(user.role) ? <Outlet /> : <Navigate to="/sem-acesso" replace />
}

export default function AppLayout() {
  const { user, company, isPending, error, refetch } = useAuth()
  const { logout } = useSessionActions()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [sidebar, setSidebar] = useState(false)
  const [logoutError, setLogoutError] = useState<unknown>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const dropdown = useRef<HTMLDetailsElement>(null)
  const active = navigation
    .flatMap((group) => group.items)
    .find((link) => (link.path === '/' ? pathname === '/' : pathname.startsWith(link.path)))
  const crumbs = active?.text ?? (pathname === '/perfil' ? 'Meu perfil' : 'Oficina OS')

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('oficina-theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !dropdown.current?.contains(event.target))
        dropdown.current?.removeAttribute('open')
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dropdown.current?.removeAttribute('open')
        setSidebar(false)
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  if (isPending)
    return (
      <main className="app-gate">
        <Brand />
        <Skeleton />
      </main>
    )
  if (error)
    return (
      <main className="app-gate">
        <Brand />
        <ErrorNotice error={error} />
        <Button onClick={() => void refetch()}>Tentar novamente</Button>
      </main>
    )
  if (!user) return <Navigate to="/login" state={{ from: pathname + search }} replace />

  const toggleTheme = () => setDark((value) => !value)

  return (
    <div className={`app-shell ${sidebar ? 'sidebar-open' : ''}`}>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      {sidebar && (
        <button
          className="mobile-overlay"
          type="button"
          onClick={() => setSidebar(false)}
          aria-label="Fechar navegação"
        />
      )}
      <aside className="sidebar" id="site-navigation">
        <div className="sidebar-brand">
          <Link to="/" onClick={() => setSidebar(false)} aria-label="Oficina OS, início">
            <Brand inverted />
          </Link>
          <IconButton
            className="sidebar-close"
            label="Fechar navegação lateral"
            onClick={() => setSidebar(false)}
          >
            <X size={20} />
          </IconButton>
        </div>
        <div className="sidebar-workspace">
          <span className="workspace-icon">
            <BriefcaseBusiness size={17} />
          </span>
          <div>
            <strong>{company?.name ?? 'Minha empresa'}</strong>
            <span>Área de trabalho</span>
          </div>
        </div>
        <nav aria-label="Navegação principal" className="sidebar-nav">
          {navigation.map((group) => {
            const items = group.items.filter((item) => !item.roles || item.roles.includes(user.role))
            return (
              items.length > 0 && (
                <div className="sidebar-group" key={group.name}>
                  <p>{group.name}</p>
                  {items.map(({ path, text, icon: Icon }) => (
                    <NavLink key={path} onClick={() => setSidebar(false)} to={path} end={path === '/'}>
                      <Icon size={18} strokeWidth={1.85} />
                      <span>{text}</span>
                    </NavLink>
                  ))}
                </div>
              )
            )
          })}
        </nav>
      </aside>
      <div className="app-workspace">
        <header className="topbar">
          <div className="crumbs">
            <IconButton
              className="sidebar-toggle"
              label="Abrir navegação"
              aria-expanded={sidebar}
              aria-controls="site-navigation"
              onClick={() => setSidebar(true)}
            >
              <Menu size={21} />
            </IconButton>
            <Link to="/" className="crumb-home">
              Área de trabalho
            </Link>
            <ChevronRight className="crumb-arrow" size={15} />
            <span>{crumbs}</span>
          </div>
          <div className="top-actions">
            <IconButton label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'} onClick={toggleTheme}>
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </IconButton>
            <span className="top-divider" aria-hidden="true" />
            <details className="account" ref={dropdown}>
              <summary aria-label="Menu da conta">
                <span className="avatar">{initials(user.name)}</span>
                <div>
                  <strong>{user.name}</strong>
                  <small>{roleLabels[user.role]}</small>
                </div>
                <ChevronDown className="account-chevron" size={15} />
              </summary>
              <div className="account-menu">
                <div className="account-info">
                  <strong>{user.name}</strong>
                  <span>{user.email}</span>
                </div>
                <Link to="/perfil" onClick={() => dropdown.current?.removeAttribute('open')}>
                  <CircleUserRound size={17} /> Meu perfil
                </Link>
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={async () => {
                    setLogoutError(null)
                    setLoggingOut(true)
                    try {
                      await logout()
                      navigate('/login', { replace: true })
                    } catch (cause) {
                      setLogoutError(cause)
                      setLoggingOut(false)
                    }
                  }}
                >
                  <LogOut size={17} /> {loggingOut ? 'Saindo…' : 'Sair'}
                </button>
              </div>
            </details>
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="workspace-content">
          <ErrorNotice error={logoutError} />
          <Outlet />
        </main>
      </div>
    </div>
  )
}
