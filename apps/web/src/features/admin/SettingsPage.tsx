import { useQuery, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  Button,
  DataState,
  ErrorNotice,
  FormField,
  PageHeader,
  Section,
  Toast,
} from '../../components/ui'
import { api } from '../../lib/api'
import type { Company } from '../auth/auth'
import { emailField } from './forms'

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da empresa.').max(160),
  document: z.string().trim().max(40),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(''), emailField]),
  address: z.string().trim().max(500),
  timezone: z
    .string()
    .trim()
    .min(1, 'Informe o fuso horário.')
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('pt-BR', { timeZone: value })
        return true
      } catch {
        return false
      }
    }, 'Informe um fuso IANA válido.'),
})

function SettingsForm({ company }: { company: Company }) {
  const cache = useQueryClient()
  const [error, setError] = useState<unknown>()
  const [message, setMessage] = useState('')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...company,
      document: company.document ?? '',
      phone: company.phone ?? '',
      email: company.email ?? '',
      address: company.address ?? '',
    },
  })
  return (
    <Section
      title="Dados da empresa"
      description="Use estes dados nas ordens impressas e nos relatórios."
    >
      <form
        noValidate
        onSubmit={handleSubmit(async (body) => {
          setError(undefined)
          try {
            const result = await api<Company>('/settings', { method: 'PATCH', body })
            cache.setQueryData(['settings'], result)
            await Promise.all(
              ['dashboard', 'financial-report', 'operations-report', 'payments'].map((key) =>
                cache.invalidateQueries({ queryKey: [key] }),
              ),
            )
            reset(body)
            setMessage('Configurações salvas.')
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Nome da empresa" name="company-name" error={errors.name?.message}>
              <input
                autoComplete="organization"
                id="company-name"
                className="control"
                {...register('name')}
              />
            </FormField>
          </div>
          <FormField label="CPF ou CNPJ" name="company-document" error={errors.document?.message}>
            <input id="company-document" className="control" {...register('document')} />
          </FormField>
          <FormField label="Telefone" name="company-phone" error={errors.phone?.message}>
            <input
              type="tel"
              autoComplete="tel"
              id="company-phone"
              className="control"
              {...register('phone')}
            />
          </FormField>
          <FormField label="E-mail" name="company-email" error={errors.email?.message}>
            <input
              type="email"
              autoComplete="email"
              id="company-email"
              className="control"
              {...register('email')}
            />
          </FormField>
          <FormField
            label="Fuso horário"
            name="company-timezone"
            error={errors.timezone?.message}
            hint="Fuso usado em datas, prazos e relatórios."
          >
            <input
              id="company-timezone"
              className="control"
              list="company-timezones"
              {...register('timezone')}
            />
            <datalist id="company-timezones">
              {[
                'America/Sao_Paulo',
                'America/Fortaleza',
                'America/Manaus',
                'America/Belem',
                'America/Cuiaba',
                'America/Rio_Branco',
                'America/Noronha',
                'UTC',
              ].map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
          </FormField>
          <div className="full-width">
            <FormField label="Endereço" name="company-address" error={errors.address?.message}>
              <textarea
                autoComplete="street-address"
                id="company-address"
                className="control"
                rows={3}
                {...register('address')}
              />
            </FormField>
          </div>
          <div className="full-width">
            <ErrorNotice error={error} />
          </div>
        </div>
        <footer className="form-actions">
          <Button variant="primary" type="submit" disabled={isSubmitting || !isDirty}>
            <Save size={17} /> {isSubmitting ? 'Salvando…' : 'Salvar configurações'}
          </Button>
        </footer>
      </form>
      {message && <Toast message={message} onClose={() => setMessage('')} />}
    </Section>
  )
}

export default function SettingsPage() {
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<Company>('/settings'),
    staleTime: 60_000,
  })
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Atualize a identificação da empresa e o fuso da operação."
      />
      <DataState
        loading={settings.isPending}
        error={settings.error}
        onRetry={() => void settings.refetch()}
      >
        {settings.data && <SettingsForm company={settings.data} />}
      </DataState>
    </>
  )
}
