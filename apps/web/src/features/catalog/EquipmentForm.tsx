import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Picklist } from '../../components/collection'
import { Button, ErrorNotice, FormField, Modal } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer, Equipment } from '../../lib/entities'

const schema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  type: z.string().trim().min(2, 'Informe o tipo de equipamento.').max(120),
  brand: z.string().trim().max(120),
  model: z.string().trim().max(120),
  serialNumber: z.string().trim().max(120),
  condition: z.string().trim().max(2000),
  description: z.string().trim().max(2000),
  notes: z.string().trim().max(4000),
})
const fields = [
  { key: 'type', label: 'Tipo', placeholder: 'Ex.: Notebook' },
  { key: 'brand', label: 'Marca', placeholder: 'Ex.: Dell' },
  { key: 'model', label: 'Modelo', placeholder: 'Ex.: Latitude 5440' },
  { key: 'serialNumber', label: 'Número de série', placeholder: 'Etiqueta do fabricante' },
  { key: 'condition', label: 'Estado de conservação', placeholder: 'Ex.: Bom, riscos leves' },
] as const

export default function EquipmentForm({
  equipment,
  customerId,
  onClose,
  onSaved,
}: {
  equipment?: Equipment
  customerId?: string
  onClose: () => void
  onSaved: (equipment: Equipment) => void
}) {
  const [error, setError] = useState<unknown>()
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: equipment?.customerId ?? customerId ?? '',
      type: equipment?.type ?? '',
      brand: equipment?.brand ?? '',
      model: equipment?.model ?? '',
      serialNumber: equipment?.serialNumber ?? '',
      condition: equipment?.condition ?? '',
      description: equipment?.description ?? '',
      notes: equipment?.notes ?? '',
    },
  })
  return (
    <Modal
      title={equipment ? 'Editar equipamento' : 'Novo equipamento'}
      description="Vincule o equipamento ao cliente proprietário."
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={handleSubmit(async ({ customerId: owner, type, ...values }) => {
          setError(undefined)
          try {
            const details = Object.fromEntries(
              Object.entries(values).map(([key, value]) => [key, value || null]),
            )
            const result = await api<Equipment>(
              equipment ? `/equipment/${equipment.id}` : '/equipment',
              {
                method: equipment ? 'PATCH' : 'POST',
                body: { ...(!equipment ? { customerId: owner } : {}), type, ...details },
              },
            )
            onSaved(result)
            onClose()
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Cliente" name="equipment-customer" error={errors.customerId?.message}>
              {equipment ? (
                <input
                  id="equipment-customer"
                  className="control"
                  value={equipment.customer?.name ?? 'Cliente vinculado'}
                  readOnly
                />
              ) : (
                <Controller
                  control={control}
                  name="customerId"
                  render={({ field }) => (
                    <Picklist<Customer>
                      id="equipment-customer"
                      path="/customers"
                      value={field.value}
                      onChange={field.onChange}
                      format={(item) => item.name}
                      params={{ archived: false }}
                    />
                  )}
                />
              )}
            </FormField>
          </div>
          {fields.map(({ key, label, placeholder }) => (
            <FormField key={key} label={label} name={`equipment-${key}`} error={errors[key]?.message}>
              <input
                id={`equipment-${key}`}
                className="control"
                placeholder={placeholder}
                {...register(key)}
              />
            </FormField>
          ))}
          <div className="full-width">
            <FormField label="Descrição" name="equipment-description">
              <textarea
                id="equipment-description"
                className="control"
                rows={2}
                {...register('description')}
              />
            </FormField>
          </div>
          <div className="full-width">
            <FormField label="Observações" name="equipment-notes">
              <textarea id="equipment-notes" className="control" rows={2} {...register('notes')} />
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
