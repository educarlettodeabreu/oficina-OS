import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  ClipboardList,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Workflow,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Brand } from '../../components/Brand'
import { Button, ErrorNotice, FormField } from '../../components/ui'
import { useAuth, useSessionActions } from './auth'

const schema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
})

export default function LoginPage() {
  const { user, isPending, error: sessionError, refetch } = useAuth()
  const { login } = useSessionActions()
  const navigate = useNavigate()
  const location = useLocation()
  const [show, setShow] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const { register, handleSubmit, formState } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  })
  const previous = (location.state as { from?: string } | null)?.from ?? '/'

  if (user) return <Navigate to={previous} replace />

  return (
    <main className="login-layout">
      <section className="login-main">
        <Brand />
        <div className="login-center">
          <span className="login-lock">
            <LockKeyhole size={23} strokeWidth={1.8} />
          </span>
          <h1>Acesse sua conta</h1>
          <p>Entre para gerenciar suas ordens de serviço.</p>
          <form
            onSubmit={handleSubmit(async (values) => {
              setError(null)
              try {
                await login(values.email, values.password)
                navigate(previous, { replace: true })
              } catch (cause) {
                setError(cause)
              }
            })}
            className="login-form"
            noValidate
          >
            <FormField label="E-mail" name="login-email" error={formState.errors.email?.message}>
              <div className="input-with-icon">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="login-email"
                  className="control"
                  autoComplete="username"
                  placeholder="voce@empresa.com.br"
                  type="email"
                  aria-invalid={Boolean(formState.errors.email)}
                  {...register('email')}
                />
              </div>
            </FormField>
            <FormField label="Senha" name="login-password" error={formState.errors.password?.message}>
              <div className="input-with-icon password-input">
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  id="login-password"
                  className="control"
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  type={show ? 'text' : 'password'}
                  aria-invalid={Boolean(formState.errors.password)}
                  {...register('password')}
                />
                <button
                  type="button"
                  className="show-password"
                  aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </FormField>
            <ErrorNotice error={error ?? sessionError} />
            {sessionError && <Button onClick={() => void refetch()}>Reconectar</Button>}
            <Button
              type="submit"
              variant="primary"
              disabled={isPending || Boolean(sessionError) || formState.isSubmitting}
            >
              {formState.isSubmitting ? 'Entrando…' : 'Entrar'} <ArrowRight size={18} />
            </Button>
          </form>
        </div>
        <footer>
          Oficina OS <span aria-hidden="true">·</span> Gestão de serviços
        </footer>
      </section>
      <section className="login-visual" aria-label="Oficina OS">
        <div className="login-visual-inner">
          <div className="login-illustration" aria-hidden="true">
            <div className="visual-frame">
              <div className="visual-frame-top">
                <span />
                <span />
                <span />
              </div>
              <div className="visual-frame-content">
                <span className="visual-frame-icon">
                  <ClipboardList size={24} />
                </span>
                <div className="visual-lines">
                  <i />
                  <i />
                </div>
                <div className="visual-card-row">
                  <span />
                  <i />
                  <b />
                </div>
                <div className="visual-card-row">
                  <span />
                  <i />
                  <b />
                </div>
                <div className="visual-card-row">
                  <span />
                  <i />
                  <b />
                </div>
              </div>
            </div>
            <div className="visual-tile visual-tile-left">
              <Workflow size={25} />
            </div>
            <div className="visual-tile visual-tile-right">
              <ClipboardCheck size={25} />
            </div>
            <div className="visual-verified">
              <Check size={16} strokeWidth={3} />
            </div>
          </div>
          <div className="login-intro">
            <h2>Da abertura à entrega.</h2>
            <p>Acompanhe cada ordem, organize o atendimento e consulte os pagamentos em um só lugar.</p>
          </div>
        </div>
        <div className="login-visual-foot">
          <span />
          <span />
          <span />
        </div>
      </section>
    </main>
  )
}
