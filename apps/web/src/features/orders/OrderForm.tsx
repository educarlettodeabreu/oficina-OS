import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Picklist } from '../../components/collection'
import { Button, ErrorNotice, FormField, IconButton, Section } from '../../components/ui'
import { api } from '../../lib/api'
import type { Customer, Equipment, Order, Person, Service } from '../../lib/entities'
import { dateInput, money, priorityLabels, timestampInZone } from '../../lib/format'
import { useAuth } from '../auth/auth'

const amount = z
  .string()
  .trim()
  .regex(/^\d{1,10}(?:[.,]\d{1,2})?$/, 'Informe um valor com até duas casas decimais.')
const schema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  equipmentId: z.string(),
  technicianId: z.string(),
  problem: z.string().trim().min(3, 'Descreva o problema.').max(8000),
  diagnosis: z.string().trim().max(8000),
  technicalNotes: z.string().trim().max(8000),
  internalNotes: z.string().trim().max(8000),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
  dueAt: z.string(),
  discount: amount,
})
type ItemInput = {
  serviceId: string
  name: string
  quantity: string
  unitPrice: string
  discount: string
  executed?: boolean
}
const itemSchema = z.object({
  serviceId: z.string(),
  quantity: z.string().regex(/^[1-9]\d{0,3}$/, 'A quantidade deve ser um número inteiro de 1 a 9.999.'),
  unitPrice: amount,
  discount: amount,
  executed: z.boolean().optional(),
})
function cents(raw: string) {
  const [integer, fraction = ''] = raw.replace(',', '.').split('.')
  if (!/^\d+$/.test(integer) || !/^\d{0,2}$/.test(fraction)) return 0n
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'))
}
function lineTotal(item: ItemInput) {
  const quantity = /^\d{1,4}$/.test(item.quantity) ? BigInt(item.quantity) : 0n
  return cents(item.unitPrice) * quantity - cents(item.discount)
}
function formatCents(value: bigint) {
  return money(Number(value) / 100)
}

export default function OrderForm({
  order,
  initialCustomer = '',
  initialEquipment = '',
  onCancel,
  onSaved,
}: {
  order?: Order
  initialCustomer?: string
  initialEquipment?: string
  onCancel: () => void
  onSaved: (order: Order) => void
}) {
  const { timezone } = useAuth()
  const [error, setError] = useState<unknown>()
  const [pendingService, setPendingService] = useState('')
  const [items, setItems] = useState<ItemInput[]>(
    () =>
      order?.items?.map((item) => ({
        serviceId: item.serviceId,
        name: item.name,
        quantity: String(item.quantity),
        unitPrice: item.unitPrice ?? '0.00',
        discount: item.discount ?? '0.00',
        executed: item.executed,
      })) ?? [],
  )
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: order?.customerId ?? initialCustomer,
      equipmentId: order?.equipmentId ?? initialEquipment,
      technicianId: order?.technicianId ?? '',
      problem: order?.problem ?? '',
      diagnosis: order?.diagnosis ?? '',
      technicalNotes: order?.technicalNotes ?? '',
      internalNotes: order?.internalNotes ?? '',
      priority: (order?.priority as z.infer<typeof schema>['priority']) ?? 'NORMAL',
      dueAt: dateInput(order?.dueAt, timezone),
      discount: order?.discount ?? '0.00',
    },
  })
  const canMarkExecution = Boolean(order && ['IN_PROGRESS', 'AWAITING_PARTS'].includes(order.status))
  const customerId = useWatch({ control, name: 'customerId' })
  const discount = useWatch({ control, name: 'discount' })
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api<Person[]>('/users/technicians'),
  })
  const previousCustomer = useQuery({
    queryKey: ['/customers', initialCustomer],
    queryFn: () => api<Customer>(`/customers/${initialCustomer}`),
    enabled: Boolean(initialCustomer),
  })
  const previousEquipment = useQuery({
    queryKey: ['/equipment', initialEquipment],
    queryFn: () => api<Equipment>(`/equipment/${initialEquipment}`),
    enabled: Boolean(initialEquipment),
  })
  const chosenService = useQuery({
    queryKey: ['/services', pendingService],
    queryFn: () => api<Service>(`/services/${pendingService}`),
    enabled: Boolean(pendingService),
  })
  const subtotal = items.reduce((total, item) => total + lineTotal(item), 0n)
  const total = subtotal - cents(discount)
  const customer = order?.customer ?? previousCustomer.data
  const equipment = order?.equipment ?? previousEquipment.data

  function updateItem(index: number, field: keyof ItemInput, value: string | boolean) {
    setItems((current) =>
      current.map((item, position) => (position === index ? { ...item, [field]: value } : item)),
    )
  }

  return (
    <form
      className="order-form"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        setError(undefined)
        try {
          const itemValues = items.map((item) => {
            const parsed = itemSchema.safeParse(item)
            if (!parsed.success) throw new Error(`${item.name}: ${parsed.error.issues[0].message}`)
            if (lineTotal(item) < 0n)
              throw new Error(`O desconto de ${item.name} excede o valor do item.`)
            const value = parsed.data
            return {
              ...value,
              quantity: Number(value.quantity),
              unitPrice: value.unitPrice.replace(',', '.'),
              discount: value.discount.replace(',', '.'),
            }
          })
          if (total < 0n) throw new Error('O desconto da ordem excede o subtotal.')
          const result = await api<Order>(order ? `/orders/${order.id}` : '/orders', {
            method: order ? 'PATCH' : 'POST',
            body: {
              customerId: values.customerId,
              equipmentId: values.equipmentId || null,
              technicianId: values.technicianId || null,
              problem: values.problem,
              diagnosis: values.diagnosis || null,
              technicalNotes: values.technicalNotes || null,
              internalNotes: values.internalNotes || null,
              priority: values.priority,
              dueAt: values.dueAt ? timestampInZone(values.dueAt, timezone) : null,
              discount: values.discount.replace(',', '.'),
              items: itemValues,
            },
          })
          onSaved(result)
        } catch (cause) {
          setError(cause)
        }
      })}
    >
      <Section
        title="Atendimento"
        description="Identifique o cliente, o equipamento e quem vai acompanhar a ordem."
        className="panel"
      >
        <div className="panel-body form-grid">
          <FormField label="Cliente" name="order-customer" error={errors.customerId?.message}>
            <Controller
              control={control}
              name="customerId"
              render={({ field }) => (
                <Picklist<Customer>
                  id="order-customer"
                  path="/customers"
                  params={{ archived: false }}
                  value={field.value}
                  format={(item) => item.name}
                  fixed={customer && { id: customer.id, label: customer.name }}
                  onChange={(value) => {
                    field.onChange(value)
                    setValue('equipmentId', '')
                  }}
                />
              )}
            />
          </FormField>
          <FormField label="Equipamento" name="order-equipment">
            <Controller
              control={control}
              name="equipmentId"
              render={({ field }) => (
                <Picklist<Equipment>
                  id="order-equipment"
                  path="/equipment"
                  params={{ customerId }}
                  disabled={!customerId}
                  value={field.value}
                  onChange={field.onChange}
                  fixed={equipment && { id: equipment.id, label: describeEquipment(equipment) }}
                  format={describeEquipment}
                />
              )}
            />
          </FormField>
          <FormField label="Técnico responsável" name="order-technician">
            <select id="order-technician" className="control" {...register('technicianId')}>
              <option value="">Atribuir depois</option>
              {order?.technician &&
                !technicians.data?.some((item) => item.id === order.technicianId) && (
                  <option value={order.technician.id}>{order.technician.name}</option>
                )}
              {technicians.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Prioridade" name="order-priority">
            <select id="order-priority" className="control" {...register('priority')}>
              {Object.entries(priorityLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Prazo estimado" name="order-due" hint={timezone}>
            <input id="order-due" className="control" type="datetime-local" {...register('dueAt')} />
          </FormField>
          <div className="full-width">
            <FormField
              label="Descrição do problema"
              name="order-problem"
              error={errors.problem?.message}
            >
              <textarea
                id="order-problem"
                className="control"
                rows={4}
                placeholder="Descreva o problema informado pelo cliente"
                {...register('problem')}
              />
            </FormField>
          </div>
          {order && (
            <>
              <FormField
                label="Diagnóstico técnico"
                name="order-diagnosis"
                error={errors.diagnosis?.message}
              >
                <textarea id="order-diagnosis" className="control" rows={3} {...register('diagnosis')} />
              </FormField>
              <FormField
                label="Observações técnicas"
                name="order-technotes"
                error={errors.technicalNotes?.message}
              >
                <textarea
                  id="order-technotes"
                  className="control"
                  rows={3}
                  {...register('technicalNotes')}
                />
              </FormField>
            </>
          )}
          <div className="full-width">
            <FormField
              label="Observações internas"
              name="order-notes"
              error={errors.internalNotes?.message}
            >
              <textarea id="order-notes" className="control" rows={3} {...register('internalNotes')} />
            </FormField>
          </div>
        </div>
      </Section>
      <Section
        title="Serviços solicitados"
        description="Adicione os serviços e revise os valores da ordem."
        className="panel"
      >
        <div className="panel-body">
          <div className="inline-field">
            <FormField label="Serviço" name="order-service">
              <Picklist<Service>
                id="order-service"
                path="/services"
                params={{ active: true }}
                value={pendingService}
                onChange={setPendingService}
                format={(service) => `${service.name} · ${money(service.price)}`}
              />
            </FormField>
            <Button
              disabled={
                !chosenService.data ||
                items.length >= 100 ||
                items.some((item) => item.serviceId === pendingService)
              }
              onClick={() => {
                const service = chosenService.data
                if (!service) return
                setItems((current) => [
                  ...current,
                  {
                    serviceId: service.id,
                    name: service.name,
                    quantity: '1',
                    unitPrice: service.price,
                    discount: '0.00',
                  },
                ])
                setPendingService('')
              }}
            >
              <Plus size={17} /> Adicionar serviço
            </Button>
          </div>
          {chosenService.isError && <ErrorNotice error={chosenService.error} />}
          {items.length > 0 ? (
            <div className="order-item-list">
              {items.map((item, index) => (
                <div className="order-item-row" key={item.serviceId}>
                  <strong>{item.name}</strong>
                  <FormField label="Quantidade" name={`item-${index}-quantity`}>
                    <input
                      id={`item-${index}-quantity`}
                      inputMode="numeric"
                      className="control"
                      value={item.quantity}
                      onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                    />
                  </FormField>
                  <FormField label="Valor unitário" name={`item-${index}-price`}>
                    <input
                      id={`item-${index}-price`}
                      inputMode="decimal"
                      className="control"
                      value={item.unitPrice}
                      onChange={(event) => updateItem(index, 'unitPrice', event.target.value)}
                    />
                  </FormField>
                  <FormField label="Desconto" name={`item-${index}-discount`}>
                    <input
                      id={`item-${index}-discount`}
                      inputMode="decimal"
                      className="control"
                      value={item.discount}
                      onChange={(event) => updateItem(index, 'discount', event.target.value)}
                    />
                  </FormField>
                  <div className="item-total">
                    <small>Total</small>
                    <strong>{formatCents(lineTotal(item))}</strong>
                  </div>
                  {canMarkExecution && (
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={item.executed ?? false}
                        onChange={(event) => updateItem(index, 'executed', event.target.checked)}
                      />{' '}
                      Executado
                    </label>
                  )}
                  <IconButton
                    label={`Remover ${item.name}`}
                    onClick={() =>
                      setItems((current) =>
                        current.filter(({ serviceId }) => serviceId !== item.serviceId),
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </IconButton>
                </div>
              ))}
            </div>
          ) : (
            <div className="order-items-empty">
              <ClipboardList size={20} /> Nenhum serviço adicionado.
            </div>
          )}
          <div className="order-totals">
            <FormField
              label="Desconto da ordem (R$)"
              name="order-discount"
              error={errors.discount?.message}
            >
              <input
                id="order-discount"
                className="control"
                inputMode="decimal"
                {...register('discount')}
              />
            </FormField>
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>{formatCents(subtotal)}</dd>
              </div>
              <div>
                <dt>Total estimado</dt>
                <dd>{formatCents(total)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </Section>
      <ErrorNotice error={error} />
      <footer className="form-actions sticky-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : order ? 'Salvar alterações' : 'Criar ordem'}
        </Button>
      </footer>
    </form>
  )
}

function describeEquipment(item: Equipment) {
  return [item.type, item.brand, item.model].filter(Boolean).join(' · ')
}
