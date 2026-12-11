import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button, ErrorNotice, FormField, Modal } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer } from '../../lib/entities'

const schema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(160),
  document: z.string().trim().max(32),
  phone: z.string().trim().max(40),
  email: z
    .string()
    .trim()
    .max(254)
    .refine(
      (value) => !value || z.string().email().safeParse(value).success,
      'Informe um e-mail válido.',
    ),
  address: z.string().trim().max(500),
  notes: z.string().trim().max(4000),
})

const fields = [
  { key: 'name', label: 'Nome', placeholder: 'Nome completo ou razão social', full: true },
  { key: 'document', label: 'CPF ou CNPJ', placeholder: 'Somente para identificação' },
  { key: 'phone', label: 'Telefone', placeholder: '(00) 00000-0000', type: 'tel' },
  { key: 'email', label: 'E-mail', placeholder: 'cliente@exemplo.com.br', type: 'email', full: true },
  { key: 'address', label: 'Endereço', placeholder: 'Rua, número, bairro e cidade', full: true },
] as const

export default function CustomerForm({
  customer,
  onClose,
  onSaved,
}: {
  customer?: Customer
  onClose: () => void
  onSaved: (customer: Customer) => void
}) {
  const [error, setError] = useState<unknown>()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: customer?.name ?? '',
      document: customer?.document ?? '',
      phone: customer?.phone ?? '',
      email: customer?.email ?? '',
      address: customer?.address ?? '',
      notes: customer?.notes ?? '',
    },
  })
  return (
    <Modal
      title={customer ? 'Editar cliente' : 'Novo cliente'}
      description="Organize os dados de contato do cliente."
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={handleSubmit(async ({ name, ...values }) => {
          setError(undefined)
          try {
            const details = Object.fromEntries(
              Object.entries(values).map(([key, value]) => [key, value || null]),
            )
            const result = await api<Customer>(customer ? `/customers/${customer.id}` : '/customers', {
              method: customer ? 'PATCH' : 'POST',
              body: { name, ...details },
            })
            onSaved(result)
            onClose()
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          {fields.map(({ key, label, placeholder, ...field }) => (
            <div className={'full' in field ? 'full-width' : ''} key={key}>
              <FormField label={label} name={`customer-${key}`} error={errors[key]?.message}>
                <input
                  id={`customer-${key}`}
                  type={'type' in field ? field.type : 'text'}
                  className="control"
                  placeholder={placeholder}
                  {...register(key)}
                />
              </FormField>
            </div>
          ))}
          <div className="full-width">
            <FormField label="Observações" name="customer-notes" error={errors.notes?.message}>
              <textarea id="customer-notes" className="control" rows={3} {...register('notes')} />
            </FormField>
          </div>
          <div className="full-width">
            <ErrorNotice error={error} />
          </div>
        </div>
        <footer className="form-actions">
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </footer>
      </form>
    </Modal>
  )
}
