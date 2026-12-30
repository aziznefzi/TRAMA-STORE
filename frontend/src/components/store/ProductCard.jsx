import { useEffect, useState } from 'react'
import {
  formatMoney,
  getProductColorHex,
  getProductImageForColor,
} from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import ProductImage from '../common/ProductImage'

export default function ProductCard({ product, onOpen }) {
  const [color, setColor] = useState(product.colors?.[0] || '')

  useEffect(() => {
    if (!product.colors?.includes(color)) {
      setColor(product.colors?.[0] || '')
    }
  }, [product.colors, color])

  const activeImageUrl = getProductImageForColor(product, color)

  return (
    <article className="group min-w-0">
      <div className="relative bg-panel">
        <button
          type="button"
          className="block w-full overflow-hidden text-left"
          onClick={() => onOpen(color)}
          aria-label={`View ${product.name}`}
        >
          <ProductImage
            id={product.slug || product.id}
            src={activeImageUrl}
            alt={`${product.name} — ${color}`}
            className="aspect-[4/5] w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.035]"
          />
        </button>

        {product.badge && (
          <span className="pointer-events-none absolute top-3 left-3 bg-canvas px-2.5 py-1.5 text-xs font-semibold tracking-[.12em] text-ink">
            {product.badge}
          </span>
        )}

        <button
          type="button"
          className="absolute right-3 bottom-3 inline-flex min-h-11 items-center gap-2 bg-paper px-3 text-sm text-ink transition hover:bg-ink hover:text-canvas"
          onClick={() => onOpen(color)}
          aria-label={`Quick add ${product.name}`}
        >
          <AppIcon name="plus" size={17} />
          <span className="hidden lg:group-hover:inline lg:group-focus-within:inline">
            Quick add
          </span>
        </button>
      </div>

      <div className="mt-4 flex items-start justify-between gap-3 text-sm">
        <button
          type="button"
          className="-mt-3 min-h-11 text-left font-medium text-ink hover:underline"
          onClick={() => onOpen(color)}
        >
          {product.name}
        </button>
        <span>{formatMoney(product.price)}</span>
      </div>

      <div className="-mt-1 text-sm text-muted">{product.type}</div>

      <div className="-ml-2 flex flex-wrap">
        {(product.colors || []).map((c) => (
          <ColorSwatch
            key={c}
            value={c}
            hex={getProductColorHex(product, c)}
            selected={color === c}
            onClick={() => setColor(c)}
          />
        ))}
      </div>
    </article>
  )
}
