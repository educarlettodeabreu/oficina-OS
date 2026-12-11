import { useState } from 'react'
import { Button, ErrorNotice, Modal } from './ui'

export default function ConfirmAction({
  title,
  description,
  label,
  onClose,
  action,
  variant = 'danger',
}: {
  title: string
  description: string
  label: string
  variant?: 'danger' | 'primary'
  onClose: () => void
  action: () => Promise<unknown>
}) {
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      title={title}
      description={description}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <div className="form-body">
        <ErrorNotice error={error} />
      </div>
      <footer className="form-actions">
        <Button onClick={onClose} disabled={busy}>
          Voltar
        </Button>
        <Button
          variant={variant}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setError(undefined)
            try {
              await action()
              onClose()
            } catch (cause) {
              setError(cause)
              setBusy(false)
            }
          }}
        >
          {busy ? 'Processando…' : label}
        </Button>
      </footer>
    </Modal>
  )
}
