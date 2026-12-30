import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { SIZES, UI_CLASSES, formatMoney } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import ProductImage from '../common/ProductImage'
import TramaDialog from '../common/TramaDialog'

export default function QuickViewModal() {
  const { quickProduct, setQuickProduct, addToCart, getStock, cart } = useStore()
  if (!quickProduct) return null

  return (
    <QuickViewContent
      key={quickProduct.p.id}
      product={quickProduct.p}
      initialColor={quickProduct.color}
      onClose={() => setQuickProduct(null)}
      onAdd={addToCart}
      getStock={getStock}
      cart={cart}
    />
  )
}

function QuickViewContent({ product, initialColor, onClose, onAdd, getStock, cart }) {
  const [color, setColor] = useState(initialColor)
  const [size, setSize] = useState('')
  const [zoom, setZoom] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  return (
    <TramaDialog title="Product details" close={onClose} kind="wide">
      <div className="grid md:grid-cols-[1fr_1fr]">
        <div className="relative overflow-hidden bg-panel">
          <ProductImage
            id={product.slug || product.id}
            src={product.imageUrl}
            alt={`${product.name}, ${zoom ? 'fabric detail' : 'studio look'}`}
            className={`max-h-[570px] min-h-64 w-full object-cover object-top transition-transform duration-500 ${
              zoom ? 'scale-[1.55]' : ''
            }`}
          />
          <div className="absolute bottom-3 left-3 flex gap-2">
            {['Studio look', 'Detail crop'].map((label, idx) => (
              <button
                type="button"
                key={label}
                aria-pressed={zoom === Boolean(idx)}
                onClick={() => setZoom(Boolean(idx))}
                className={UI_CLASSES.outline}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 md:p-10">
          <p className="text-xs font-semibold tracking-[.2em] text-earth uppercase">
            {product.type} / Chapter 01
          </p>
          <h3 className="mt-3 font-serif text-5xl leading-none">{product.name}</h3>
          <p className="mt-4 text-lg">{formatMoney(product.price)}</p>
          <p className="mt-5 text-sm leading-6 text-muted">{product.note}</p>

          <div className="mt-7 border-t border-line pt-5">
            <p className="text-sm">
              Color: <strong className="font-medium">{color}</strong>
            </p>
            <div className="-ml-2 flex">
              {product.colors.map((c) => (
                <ColorSwatch
                  key={c}
                  value={c}
                  selected={c === color}
                  onClick={() => {
                    setColor(c)
                    setSize('')
                  }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <p>Select size</p>
            <button
              type="button"
              className="min-h-11 text-ink underline underline-offset-4"
              onClick={() => setGuideOpen(!guideOpen)}
              aria-expanded={guideOpen}
            >
              Size guide
            </button>
          </div>

          {guideOpen && (
            <p className="mb-3 border border-line p-3 text-sm leading-6 text-muted">
              Body chest measurement: XS 32–34 in, S 35–36 in, M 37–39 in, L 40–42 in, XL 43–45 in.
            </p>
          )}

          <div className="grid grid-cols-5 gap-2">
            {SIZES.map((s) => {
              const inCartQty =
                cart.find((item) => item.id === product.id && item.color === color && item.size === s)
                  ?.qty ?? 0
              const available = getStock(product, color, s) > inCartQty

              return (
                <button
                  type="button"
                  key={s}
                  disabled={!available}
                  aria-pressed={size === s}
                  aria-label={`${s}${available ? '' : ', unavailable'}`}
                  onClick={() => setSize(s)}
                  className={`min-h-11 border text-sm disabled:text-muted disabled:line-through ${
                    size === s ? 'border-ink bg-ink text-canvas' : 'border-line text-ink'
                  }`}
                >
                  {s}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            disabled={!size}
            className={`${UI_CLASSES.primary} mt-6 w-full`}
            onClick={() => onAdd({ id: product.id, color, size, qty: 1 })}
          >
            Add to Bag <AppIcon name="arrow" size={18} />
          </button>
        </div>
      </div>
    </TramaDialog>
  )
}
