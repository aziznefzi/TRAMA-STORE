import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import {
  UI_CLASSES,
  formatMoney,
  getProductColorHex,
  getProductImageForColor,
} from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import EmptyState from '../common/EmptyState'
import ProductImage from '../common/ProductImage'

const MAX_HOME_SLOTS = 4

export default function ProductsVariantsGrid() {
  const {
    products,
    homeShowcase,
    adminMatch,
    setVariantProduct,
    setEditingProduct,
    deleteProduct,
    updateFeaturedProducts,
    refreshAdminWorkspace,
    adminLoading,
  } = useStore()
  const [confirmDeleteId, setConfirmDeleteId] = useState('')
  const [busyId, setBusyId] = useState('')
  const [previewColors, setPreviewColors] = useState({})

  const matched = products.filter((p) => adminMatch(`${p.name} ${p.category} ${p.type}`))
  const pinnedIds = homeShowcase.pinnedIds
  const activeHomeIds = new Set(homeShowcase.items.map((p) => p.id))
  const showcaseFull = pinnedIds.length >= MAX_HOME_SLOTS

  const persistFeatured = async (nextIds, busyKey) => {
    setBusyId(busyKey)
    try {
      await updateFeaturedProducts(nextIds)
    } finally {
      setBusyId('')
    }
  }

  const handlePinProduct = (productId) => {
    if (pinnedIds.includes(productId) || pinnedIds.length >= MAX_HOME_SLOTS) return
    persistFeatured([...pinnedIds, productId], productId)
  }

  const handleUnpinProduct = (productId) => {
    persistFeatured(
      pinnedIds.filter((id) => id !== productId),
      productId,
    )
  }

  const handleReplaceSlot = (slotIndex, productId) => {
    const next = [...pinnedIds]
    const existingIndex = next.indexOf(productId)
    if (existingIndex !== -1) {
      next.splice(existingIndex, 1)
    }
    next[slotIndex] = productId
    persistFeatured(next.filter(Boolean).slice(0, MAX_HOME_SLOTS), productId)
  }

  const handleMoveSlot = (index, delta) => {
    const target = index + delta
    if (target < 0 || target >= pinnedIds.length) return
    const next = [...pinnedIds]
    ;[next[index], next[target]] = [next[target], next[index]]
    persistFeatured(next, pinnedIds[index])
  }

  const handleResetAuto = () => {
    if (!pinnedIds.length) return
    persistFeatured([], 'reset-auto')
  }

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

  const modeBadge =
    homeShowcase.mode === 'curated'
      ? { label: 'Curated · 4 / 4 Pinned', cls: 'bg-[#e1ece3] text-[#31513a]' }
      : homeShowcase.mode === 'hybrid'
        ? {
            label: `${homeShowcase.pinnedCount} / 4 Pinned · Auto Fill`,
            cls: 'bg-[#f2e8d5] text-[#694718]',
          }
        : { label: 'Auto · Latest 4', cls: 'bg-panel text-muted' }

  return (
    <div className="space-y-6">
      {/* Homepage 4-Product Showcase Curation Panel */}
      <section className="border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
              Homepage Showcase
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h2 className="font-serif text-3xl text-ink">Homepage 4-piece display</h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${modeBadge.cls}`}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {modeBadge.label}
              </span>
            </div>
            <p className="mt-1.5 max-w-2xl text-sm text-muted">
              The storefront homepage displays 4 products only. When fewer than 4 pieces are pinned,
              remaining slots automatically show your latest added products. All catalog pieces
              remain visible on the dedicated <span className="text-ink">/products</span> page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pinnedIds.length > 0 && (
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={handleResetAuto}
                className={UI_CLASSES.outline}
              >
                Reset to Auto (Latest 4)
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((slotIdx) => {
            const slotProduct = homeShowcase.items[slotIdx] || null
            const isPinnedSlot = slotIdx < pinnedIds.length
            const isBusy =
              Boolean(slotProduct && busyId === slotProduct.id) || busyId === 'reset-auto'

            if (!slotProduct) {
              return (
                <div
                  key={`empty-home-slot-${slotIdx}`}
                  className="flex min-h-[152px] flex-col items-center justify-center border border-dashed border-line bg-canvas p-5 text-center"
                >
                  <p className="text-xs font-semibold tracking-[.18em] text-muted uppercase">
                    Slot 0{slotIdx + 1}
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    Add more catalog pieces to fill this slot.
                  </p>
                </div>
              )
            }

            const thumb = getProductImageForColor(slotProduct, slotProduct.colors?.[0])

            return (
              <article
                key={`${isPinnedSlot ? 'pinned' : 'auto'}-${slotProduct.id}`}
                className={`flex flex-col justify-between border bg-canvas p-4 ${
                  isPinnedSlot ? 'border-line' : 'border-dashed border-line'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isPinnedSlot
                          ? 'bg-[#e1ece3] text-[#31513a]'
                          : 'bg-panel text-muted'
                      }`}
                    >
                      <span className="size-1.5 rounded-full bg-current" />
                      {isPinnedSlot ? `Pinned · 0${slotIdx + 1}` : `Auto · 0${slotIdx + 1}`}
                    </span>
                    <span className="text-xs text-muted">{formatMoney(slotProduct.price)}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <ProductImage
                      id={slotProduct.slug || slotProduct.id}
                      src={thumb}
                      alt={slotProduct.name}
                      className="h-16 w-12 shrink-0 bg-panel object-cover object-top"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-serif text-lg leading-snug text-ink">
                        {slotProduct.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {slotProduct.category} · {slotProduct.type}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  {isPinnedSlot ? (
                    <>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={slotIdx === 0 || isBusy}
                          aria-label={`Move homepage slot ${slotIdx + 1} left`}
                          onClick={() => handleMoveSlot(slotIdx, -1)}
                          className="inline-flex size-9 items-center justify-center border border-line bg-paper text-ink transition hover:border-muted disabled:opacity-35"
                        >
                          <AppIcon name="arrowLeft" size={16} />
                        </button>
                        <button
                          type="button"
                          disabled={slotIdx >= pinnedIds.length - 1 || isBusy}
                          aria-label={`Move homepage slot ${slotIdx + 1} right`}
                          onClick={() => handleMoveSlot(slotIdx, 1)}
                          className="inline-flex size-9 items-center justify-center border border-line bg-paper text-ink transition hover:border-muted disabled:opacity-35"
                        >
                          <AppIcon name="arrowRight" size={16} />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUnpinProduct(slotProduct.id)}
                        className="min-h-9 px-2 text-xs font-medium text-muted underline hover:text-ink disabled:opacity-40"
                      >
                        Unpin
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] text-muted">Latest release</span>
                      <button
                        type="button"
                        disabled={isBusy || showcaseFull}
                        onClick={() => handlePinProduct(slotProduct.id)}
                        className="min-h-9 px-2 text-xs font-medium text-earth underline hover:text-ink disabled:opacity-40"
                      >
                        Pin slot
                      </button>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Catalog Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper px-5 py-4">
        <div>
          <p className="text-sm font-medium text-ink">{matched.length} catalog pieces</p>
          <p className="text-xs text-muted">
            Add garments with multiple color-linked images, pin up to 4 to the homepage, manage
            stock, or remove pieces.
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
            const isBusy = busyId === product.id || busyId === 'reset-auto'
            const activeColor = previewColors[product.id] || product.colors?.[0] || ''
            const activeImage = getProductImageForColor(product, activeColor)
            const pinnedIdx = pinnedIds.indexOf(product.id)
            const isPinned = pinnedIdx !== -1
            const isAutoHome = !isPinned && activeHomeIds.has(product.id)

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
                  {(isPinned || isAutoHome) && (
                    <span
                      className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium ${
                        isPinned
                          ? 'bg-[#e1ece3] text-[#31513a]'
                          : 'bg-canvas/95 text-muted'
                      }`}
                    >
                      {isPinned ? `Home · 0${pinnedIdx + 1}` : 'Home · Auto'}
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

                  {/* Homepage 4-Slot Pin / Replace Control */}
                  <div className="mt-auto border-t border-line pt-3">
                    {isPinned ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUnpinProduct(product.id)}
                        className={`${UI_CLASSES.outline} w-full text-xs`}
                      >
                        <AppIcon name="star" size={15} className="text-earth" />
                        Unpin from homepage (Slot 0{pinnedIdx + 1})
                      </button>
                    ) : !showcaseFull ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePinProduct(product.id)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 bg-ink px-3 text-xs font-medium text-canvas transition hover:opacity-85 disabled:opacity-40"
                      >
                        <AppIcon name="starOutline" size={15} />
                        Feature on homepage
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-muted">Replace homepage slot:</p>
                        <div className="grid grid-cols-4 gap-1">
                          {[0, 1, 2, 3].map((idx) => (
                            <button
                              key={idx}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReplaceSlot(idx, product.id)}
                              className="inline-flex min-h-9 items-center justify-center border border-line bg-paper text-xs font-medium text-ink transition hover:border-earth hover:text-earth disabled:opacity-40"
                            >
                              0{idx + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2">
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
