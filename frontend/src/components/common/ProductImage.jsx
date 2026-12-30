import { useEffect, useState } from 'react'
import { resolveImageUrl } from '../../services/storeApi'

export default function ProductImage({ id, src, alt, className = '' }) {
  const resolvedSrc = resolveImageUrl(src, id)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [resolvedSrc])

  if (failed || !resolvedSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`grid place-items-center bg-panel text-center font-serif text-2xl text-muted ${className}`}
      >
        TRAMA
      </div>
    )
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}
