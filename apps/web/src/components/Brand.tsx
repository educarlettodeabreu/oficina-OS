export function Brand({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className={`brand ${inverted ? 'brand-inverted' : ''}`}>
      <img src="/oficina.svg" width="38" height="38" alt="" />
      <span>
        Oficina<span className="brand-os">OS</span>
      </span>
    </div>
  )
}
