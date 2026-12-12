import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { MIN_PASSWORD_LENGTH, roleLabels } from '@ordem/shared'
import { Button, ErrorNotice, FormField, PageHeader, Section, Toast } from '../../components/ui'
import { useAuth, useSessionActions } from '../auth/auth'
import { passwordField } from './forms'

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Informe sua senha atual.'),
    newPassword: passwordField,
    confirmation: z.string().min(1, 'Confirme a nova senha.'),
  })
  .refine((input) => input.newPassword !== input.currentPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da senha atual.',
  })
  .refine((input) => input.confirmation === input.newPassword, {
    path: ['confirmation'],
    message: 'As senhas devem ser iguais.',
  })

export default function ProfilePage() {
  const { user } = useAuth()
  const { changePassword } = useSessionActions()
  const [error, setError] = useState<unknown>()
  const [message, setMessage] = useState('')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmation: '' },
  })

  if (!user) return null
  return (
    <>
      <PageHeader title="Meu perfil" description="Consulte seus dados de acesso e atualize sua senha." />
      <div className="split-panels">
        <Section title="Minha conta">
          <dl className="form-body details-grid">
            <div>
              <dt>Nome</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt>E-mail</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Perfil</dt>
              <dd>{roleLabels[user.role]}</dd>
            </div>
          </dl>
        </Section>
        <Section title="Alterar senha" description="A nova senha será usada nos próximos acessos.">
          <form
            noValidate
            onSubmit={handleSubmit(async ({ currentPassword, newPassword }) => {
              setError(undefined)
              try {
                await changePassword(currentPassword, newPassword)
                reset()
                setMessage('Sua senha foi alterada.')
              } catch (cause) {
                setError(cause)
              }
            })}
          >
            <div className="form-body form-grid">
              <div className="full-width">
                <FormField
                  label="Senha atual"
                  name="current-password"
                  error={errors.currentPassword?.message}
                >
                  <input
                    id="current-password"
                    className="control"
                    type="password"
                    autoComplete="current-password"
                    {...register('currentPassword')}
                  />
                </FormField>
              </div>
              <div className="full-width">
                <FormField
                  label="Nova senha"
                  name="new-password"
                  error={errors.newPassword?.message}
                  hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.`}
                >
                  <input
                    id="new-password"
                    className="control"
                    type="password"
                    autoComplete="new-password"
                    {...register('newPassword')}
                  />
                </FormField>
              </div>
              <div className="full-width">
                <FormField
                  label="Confirmar nova senha"
                  name="confirm-password"
                  error={errors.confirmation?.message}
                >
                  <input
                    id="confirm-password"
                    className="control"
                    type="password"
                    autoComplete="new-password"
                    {...register('confirmation')}
                  />
                </FormField>
              </div>
              <div className="full-width">
                <ErrorNotice error={error} />
              </div>
            </div>
            <footer className="form-actions">
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                <KeyRound size={17} /> {isSubmitting ? 'Alterando…' : 'Alterar senha'}
              </Button>
            </footer>
          </form>
        </Section>
      </div>
      {message && <Toast message={message} onClose={() => setMessage('')} />}
    </>
  )
}
