import { useState } from 'react'

export default function ProductImage({ id, alt, className = '' }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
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
      src={`/trama/${id}.webp`}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}
