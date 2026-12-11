import { ArrowLeft, SearchX, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

export function MessagePage({ unauthorized = false }: { unauthorized?: boolean }) {
  const Icon = unauthorized ? ShieldAlert : SearchX
  return (
    <section className="card message-page">
      <span>
        <Icon size={28} />
      </span>
      <h1>{unauthorized ? 'Acesso não autorizado' : 'Página não encontrada'}</h1>
      <p>
        {unauthorized
          ? 'Seu perfil não tem permissão para acessar esta página.'
          : 'O endereço solicitado não está disponível.'}
      </p>
      <Link to="/" className="button primary">
        <ArrowLeft size={17} /> Voltar ao Dashboard
      </Link>
    </section>
  )
}
