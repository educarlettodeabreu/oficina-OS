import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui'
import OrderForm from './OrderForm'

export default function CreateOrderPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const cache = useQueryClient()
  return (
    <>
      <Link className="back-link" to="/ordens">
        <ArrowLeft size={17} /> Ordens de serviço
      </Link>
      <PageHeader
        title="Nova ordem de serviço"
        description="Registre o atendimento e organize os serviços solicitados."
      />
      <OrderForm
        initialCustomer={params.get('customerId') ?? ''}
        initialEquipment={params.get('equipmentId') ?? ''}
        onCancel={() => navigate('/ordens')}
        onSaved={(order) => {
          void cache.invalidateQueries({ queryKey: ['/orders'] })
          void cache.invalidateQueries({ queryKey: ['dashboard'] })
          navigate(`/ordens/${order.id}`, { replace: true, state: { created: true } })
        }}
      />
    </>
  )
}
