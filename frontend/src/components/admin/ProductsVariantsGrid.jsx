import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatMoney, getProductColorHex, getProductImageForColor } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import EmptyState from '../common/EmptyState'
import ProductImage from '../common/ProductImage'

export default function ProductsVariantsGrid() {
  const {
    products,
    adminMatch,
    setVariantProduct,
    setEditingProduct,
    deleteProduct,
    refreshAdminWorkspace,
    adminLoading,
  } = useStore()
  const [confirmDeleteId, setConfirmDeleteId] = useState('')
  const [busyId, setBusyId] = useState('')
  const [previewColors, setPreviewColors] = useState({})

  const matched = products.filter((p) => adminMatch(`${p.name} ${p.category} ${p.type}`))

  const handleDelete = async (product) => {
    if (confirmDeleteId !== product.id) {
      setConfirmDeleteId(product.id)
      return
    }
    setBusyId(product.id)
    try {
      await deleteProduct(product)
      setConfirmDeleteId('')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper px-5 py-4">
        <div>
          <p className="text-sm font-medium text-ink">{matched.length} catalog pieces</p>
          <p className="text-xs text-muted">
            Add garments with multiple color-linked images (device upload or URL), manage stock, or remove pieces.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={adminLoading}
            className={UI_CLASSES.outline}
            onClick={() => refreshAdminWorkspace()}
          >
            <AppIcon name="refresh" size={16} />
            Refresh
          </button>
          <button
            type="button"
            className={UI_CLASSES.primary}
            onClick={() => setEditingProduct({ mode: 'create' })}
          >
            <AppIcon name="plus" size={18} />
            Add product
          </button>
        </div>
      </div>

      {matched.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {matched.map((product) => {
            const isConfirming = confirmDeleteId === product.id
            const isBusy = busyId === product.id
            const activeColor = previewColors[product.id] || product.colors?.[0] || ''
            const activeImage = getProductImageForColor(product, activeColor)

            return (
              <article key={product.id} className="flex flex-col border border-line bg-paper">
                <div className="relative bg-panel">
                  <ProductImage
                    id={product.slug || product.id}
                    src={activeImage}
                    alt={product.name}
                    className="aspect-[4/5] w-full object-cover object-top"
                  />
                  {product.badge && (
                    <span className="absolute top-3 left-3 bg-canvas px-2 py-1 text-[11px] font-semibold tracking-[.12em] text-ink">
                      {product.badge}
                    </span>
                  )}
                  {(product.images?.length || 0) > 1 && (
                    <span className="absolute right-3 bottom-3 bg-canvas/90 px-2 py-1 text-[11px] font-medium text-ink">
                      {product.images.length} photos
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs text-muted">
                    {product.category} · {product.type}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-medium leading-tight">
                    {product.name}
                  </h2>
                  <p className="mt-1.5 text-sm text-muted">
                    {formatMoney(product.price)} · {product.totalStock ?? 0} in stock
                  </p>

                  {product.colors?.length > 0 && (
                    <div className="-ml-2 mt-1 flex flex-wrap">
                      {product.colors.map((c) => (
                        <ColorSwatch
                          key={c}
                          value={c}
                          hex={getProductColorHex(product, c)}
                          selected={activeColor === c}
                          onClick={() =>
                            setPreviewColors((prev) => ({ ...prev, [product.id]: c }))
                          }
                        />
                      ))}
                    </div>
                  )}

                  <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
                    <button
                      type="button"
                      className={UI_CLASSES.outline}
                      onClick={() => setEditingProduct({ mode: 'edit', product })}
                    >
                      <AppIcon name="edit" size={15} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className={UI_CLASSES.outline}
                      onClick={() => setVariantProduct(product)}
                    >
                      <AppIcon name="box" size={15} />
                      Stock
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(product)}
                    onBlur={() => {
                      if (isConfirming) setConfirmDeleteId('')
                    }}
                    className={`mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 border text-xs font-medium transition disabled:opacity-40 ${
                      isConfirming
                        ? 'border-[#783d37] bg-[#783d37] text-white'
                        : 'border-line bg-paper text-[#783d37] hover:border-[#783d37]'
                    }`}
                  >
                    <AppIcon name="trash" size={15} />
                    {isConfirming ? 'Click again to confirm delete' : 'Delete product'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <EmptyState
          message="No products available right now."
          detail="Add your first garment with color-matched images to publish it to the storefront."
          onRefresh={() => refreshAdminWorkspace()}
          refreshing={adminLoading}
          actionLabel="Add product"
          onAction={() => setEditingProduct({ mode: 'create' })}
        />
      )}
    </div>
  )
}
