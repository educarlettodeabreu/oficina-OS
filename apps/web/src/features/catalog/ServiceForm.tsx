import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Picklist } from '../../components/collection'
import { Button, ErrorNotice, FormField, Modal } from '../../components/ui'
import { api } from '../../lib/api'
import type { Category, Service } from '../../lib/entities'

const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(160),
  categoryId: z.string().min(1, 'Selecione a categoria.'),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,10}(?:[.,]\d{1,2})?$/, 'Informe um preço válido, como 120,00.'),
  estimatedMinutes: z
    .string()
    .trim()
    .refine(
      (value) => !value || (/^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 525_600),
      'Informe uma duração em minutos.',
    ),
  description: z.string().trim().max(2000),
  active: z.boolean(),
})
const categorySchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(160),
  description: z.string().trim().max(2000),
  active: z.boolean(),
})

export function ServiceForm({
  service,
  onClose,
  onSaved,
}: {
  service?: Service
  onClose: () => void
  onSaved: () => void
}) {
  const [error, setError] = useState<unknown>()
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof serviceSchema>>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: service?.name ?? '',
      categoryId: service?.categoryId ?? '',
      price: service?.price ?? '',
      estimatedMinutes: service?.estimatedMinutes?.toString() ?? '',
      description: service?.description ?? '',
      active: service?.active ?? true,
    },
  })
  return (
    <Modal
      title={service ? 'Editar serviço' : 'Novo serviço'}
      description="Defina o preço padrão e o tempo de execução."
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setError(undefined)
          try {
            await api(service ? `/services/${service.id}` : '/services', {
              method: service ? 'PATCH' : 'POST',
              body: {
                ...values,
                price: values.price.replace(',', '.'),
                estimatedMinutes: values.estimatedMinutes ? Number(values.estimatedMinutes) : null,
                description: values.description || null,
              },
            })
            onSaved()
            onClose()
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          <FormField label="Nome" name="service-name" error={errors.name?.message}>
            <input id="service-name" className="control" {...register('name')} />
          </FormField>
          <FormField label="Categoria" name="service-category" error={errors.categoryId?.message}>
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <Picklist<Category>
                  id="service-category"
                  path="/categories"
                  params={{ active: true }}
                  value={field.value}
                  onChange={field.onChange}
                  format={(item) => item.name}
                  fixed={service?.category && { id: service.categoryId, label: service.category.name }}
                />
              )}
            />
          </FormField>
          <FormField label="Preço padrão (R$)" name="service-price" error={errors.price?.message}>
            <input
              id="service-price"
              className="control"
              inputMode="decimal"
              placeholder="0,00"
              {...register('price')}
            />
          </FormField>
          <FormField
            label="Tempo estimado (minutos)"
            name="service-minutes"
            error={errors.estimatedMinutes?.message}
          >
            <input
              id="service-minutes"
              className="control"
              inputMode="numeric"
              placeholder="Ex.: 60"
              {...register('estimatedMinutes')}
            />
          </FormField>
          <div className="full-width">
            <FormField label="Descrição" name="service-description">
              <textarea
                id="service-description"
                className="control"
                rows={3}
                {...register('description')}
              />
            </FormField>
          </div>
          <label className="check-label full-width">
            <input type="checkbox" {...register('active')} /> Serviço ativo
          </label>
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

export function CategoryForm({
  category,
  onClose,
  onSaved,
}: {
  category?: Category
  onClose: () => void
  onSaved: () => void
}) {
  const [error, setError] = useState<unknown>()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof categorySchema>>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      description: category?.description ?? '',
      active: category?.active ?? true,
    },
  })
  return (
    <Modal title={category ? 'Editar categoria' : 'Nova categoria'} onClose={onClose}>
      <form
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setError(undefined)
          try {
            await api(category ? `/categories/${category.id}` : '/categories', {
              method: category ? 'PATCH' : 'POST',
              body: { ...values, description: values.description || null },
            })
            onSaved()
            onClose()
          } catch (cause) {
            setError(cause)
          }
        })}
      >
        <div className="form-body form-grid">
          <div className="full-width">
            <FormField label="Nome" name="category-name" error={errors.name?.message}>
              <input id="category-name" className="control" {...register('name')} />
            </FormField>
          </div>
          <div className="full-width">
            <FormField label="Descrição" name="category-description">
              <textarea
                id="category-description"
                className="control"
                rows={3}
                {...register('description')}
              />
            </FormField>
          </div>
          <label className="check-label full-width">
            <input type="checkbox" {...register('active')} /> Categoria ativa
          </label>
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
