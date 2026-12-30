import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import {
  COLOR_HEX,
  PRODUCT_CATEGORIES,
  PRODUCT_TYPES,
  UI_CLASSES,
  getProductColorHex,
} from '../../data/catalog'
import { storeApi } from '../../services/storeApi'
import AppIcon from '../common/AppIcon'
import ProductImage from '../common/ProductImage'
import TramaDialog from '../common/TramaDialog'

const COLOR_PRESETS = Object.entries(COLOR_HEX)

function buildInitialImages(product) {
  if (!product) return []
  if (Array.isArray(product.images) && product.images.length > 0) {
    return product.images.map((img, idx) => ({
      uid: img.id || `img-${idx}`,
      url: img.url,
      color: img.color,
      colorHex: getProductColorHex(product, img.color),
    }))
  }
  if (product.imageUrl) {
    const firstColor = product.colors?.[0] || 'Charcoal'
    return [
      {
        uid: 'img-0',
        url: product.imageUrl,
        color: firstColor,
        colorHex: getProductColorHex(product, firstColor),
      },
    ]
  }
  return []
}

export default function ProductEditorModal() {
  const { editingProduct, setEditingProduct, createProduct, editProduct } = useStore()
  if (!editingProduct) return null

  return (
    <ProductEditorForm
      key={editingProduct.mode === 'edit' ? editingProduct.product.id : 'create'}
      mode={editingProduct.mode}
      product={editingProduct.product || null}
      onClose={() => setEditingProduct(null)}
      onCreate={createProduct}
      onEdit={editProduct}
    />
  )
}

function ProductEditorForm({ mode, product, onClose, onCreate, onEdit }) {
  const isEdit = mode === 'edit' && Boolean(product)

  const [name, setName] = useState(product?.name || '')
  const [category, setCategory] = useState(product?.category || 'Women')
  const [type, setType] = useState(product?.type || 'Tailoring')
  const [price, setPrice] = useState(product ? String(product.price) : '')
  const [badge, setBadge] = useState(product?.badge || '')
  const [note, setNote] = useState(product?.note || '')
  const [defaultStock, setDefaultStock] = useState('6')

  // Unlimited color-linked images gallery
  const [images, setImages] = useState(() => buildInitialImages(product))

  // Draft controls for adding the next image(s)
  const [draftColor, setDraftColor] = useState('Charcoal')
  const [draftHex, setDraftHex] = useState(COLOR_HEX.Charcoal)
  const [imageMode, setImageMode] = useState('upload') // 'upload' | 'url'
  const [draftUrl, setDraftUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const selectPresetColor = (colorName, hex) => {
    setDraftColor(colorName)
    setDraftHex(hex)
  }

  const handleFilesUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return

    const cleanColor = draftColor.trim()
    if (cleanColor.length < 2) {
      setError('Enter a color name (at least 2 characters) before uploading.')
      return
    }
    if (images.length + files.length > 30) {
      setError('A product can have at most 30 images.')
      return
    }

    setError('')
    setUploading(true)
    try {
      const uploaded = []
      for (const file of files) {
        const saved = await storeApi.uploadProductImage(file)
        uploaded.push({
          uid: `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url: saved.imageUrl,
          color: cleanColor,
          colorHex: draftHex,
        })
      }
      setImages((prev) => [...prev, ...uploaded])
    } catch (err) {
      setError(err.message || 'Image upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleAddUrlImage = () => {
    const trimmedUrl = draftUrl.trim()
    const cleanColor = draftColor.trim()
    setError('')

    if (cleanColor.length < 2) {
      setError('Enter a color name (at least 2 characters) for this image.')
      return
    }
    if (!trimmedUrl) {
      setError('Paste an HTTPS image URL first.')
      return
    }
    if (images.length >= 30) {
      setError('A product can have at most 30 images.')
      return
    }

    setImages((prev) => [
      ...prev,
      {
        uid: `url-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        url: trimmedUrl,
        color: cleanColor,
        colorHex: draftHex,
      },
    ])
    setDraftUrl('')
  }

  const updateImageColor = (uid, nextColor, nextHex) => {
    setImages((prev) =>
      prev.map((img) =>
        img.uid === uid
          ? {
              ...img,
              color: nextColor,
              colorHex: nextHex ?? COLOR_HEX[nextColor] ?? img.colorHex,
            }
          : img,
      ),
    )
  }

  const promoteToPrimary = (uid) => {
    setImages((prev) => {
      const idx = prev.findIndex((i) => i.uid === uid)
      if (idx <= 0) return prev
      const copy = [...prev]
      const [chosen] = copy.splice(idx, 1)
      copy.unshift(chosen)
      return copy
    })
  }

  const removeImage = (uid) => {
    setImages((prev) => prev.filter((img) => img.uid !== uid))
  }

  const distinctColors = Array.from(new Set(images.map((i) => i.color.trim()).filter(Boolean)))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!images.length) {
      setError('Add at least one product image with its color before saving.')
      return
    }

    const sanitizedImages = images.map((img) => ({
      url: img.url.trim(),
      color: img.color.trim(),
      colorHex: /^#[0-9a-f]{6}$/i.test(img.colorHex) ? img.colorHex : '#171717',
    }))

    if (sanitizedImages.some((img) => !img.url || img.color.length < 2)) {
      setError('Every image must have a valid URL and a color name (min 2 chars).')
      return
    }

    const numericPrice = Number(price)
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Please enter a valid price greater than 0.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        name: name.trim(),
        category,
        type,
        price: numericPrice,
        images: sanitizedImages,
        badge: badge.trim(),
        note: note.trim(),
      }

      if (isEdit) {
        await onEdit(product.id, payload)
      } else {
        await onCreate({
          ...payload,
          defaultStock: Math.max(0, Number(defaultStock) || 0),
        })
      }
    } catch (err) {
      setError(err.message || 'Failed to save product.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <TramaDialog
      title={isEdit ? `Edit ${product.name}` : 'Add New Product'}
      close={onClose}
      kind="wide"
    >
      <form onSubmit={handleSubmit} className="grid gap-6 p-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Left Column: Core Garment Details */}
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="border border-[#9f2b2b]/40 bg-[#f2e0de] px-4 py-3 text-sm text-[#783d37]"
            >
              {error}
            </div>
          )}

          <label className="block text-sm text-ink">
            Product Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. The Cashmere Overcoat"
              className={`${UI_CLASSES.input} mt-2`}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-ink">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`${UI_CLASSES.input} mt-2`}
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm text-ink">
              Piece Type
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={`${UI_CLASSES.input} mt-2`}
              >
                {PRODUCT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm text-ink">
              Price (USD)
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="245"
                className={`${UI_CLASSES.input} mt-2`}
              />
            </label>

            <label className="block text-sm text-ink">
              Badge <span className="text-muted">(optional)</span>
              <input
                type="text"
                maxLength={24}
                value={badge}
                onChange={(e) => setBadge(e.target.value.toUpperCase())}
                placeholder="NEW / LIMITED"
                className={`${UI_CLASSES.input} mt-2`}
              />
            </label>

            {!isEdit && (
              <label className="block text-sm text-ink">
                Initial Stock / Size
                <input
                  type="number"
                  min="0"
                  max="9999"
                  value={defaultStock}
                  onChange={(e) => setDefaultStock(e.target.value)}
                  className={`${UI_CLASSES.input} mt-2`}
                />
              </label>
            )}
          </div>

          <label className="block text-sm text-ink">
            Editorial Description
            <textarea
              rows={4}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Cut, material, and silhouette details..."
              className={`${UI_CLASSES.input} mt-2 py-2`}
            />
          </label>

          <div className="border-t border-line pt-4 text-xs text-muted">
            <p>
              Assigned colors ({distinctColors.length}):{' '}
              <span className="text-ink">
                {distinctColors.length ? distinctColors.join(', ') : 'None yet — add an image'}
              </span>
            </p>
            <p className="mt-1">
              Shoppers switch garment photography by clicking each color swatch on the storefront.
            </p>
          </div>
        </div>

        {/* Right Column: Unlimited Color-Linked Photography Gallery */}
        <div className="flex flex-col border border-line bg-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-[.16em] text-earth uppercase">
              Color Photography Gallery
            </p>
            <span className="text-xs text-muted">{images.length} / 30 images</span>
          </div>

          {/* Step 1: Pick or type the color for the next image(s) */}
          <div className="mt-3 space-y-2 border border-line bg-paper p-3">
            <p className="text-xs font-medium text-ink">1. Choose color for the image</p>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map(([presetName, presetHex]) => {
                const active = draftColor.toLowerCase() === presetName.toLowerCase()
                return (
                  <button
                    key={presetName}
                    type="button"
                    onClick={() => selectPresetColor(presetName, presetHex)}
                    className={`inline-flex min-h-9 items-center gap-1.5 border px-2.5 text-xs transition ${
                      active
                        ? 'border-ink bg-panel font-medium text-ink'
                        : 'border-line bg-paper text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className="size-3 rounded-full border border-[#8b8276]"
                      style={{ background: presetHex }}
                    />
                    {presetName}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-[1fr_auto] items-center gap-2 pt-1">
              <input
                type="text"
                aria-label="Color name for image"
                value={draftColor}
                maxLength={40}
                onChange={(e) => {
                  const val = e.target.value
                  setDraftColor(val)
                  if (COLOR_HEX[val]) setDraftHex(COLOR_HEX[val])
                }}
                placeholder="Color name (e.g. Charcoal, Olive)"
                className={UI_CLASSES.input}
              />
              <label
                className="flex min-h-11 cursor-pointer items-center gap-2 border border-line bg-paper px-2.5 text-xs text-muted"
                title="Pick swatch hex color"
              >
                <input
                  type="color"
                  aria-label="Swatch hex color"
                  value={draftHex}
                  onChange={(e) => setDraftHex(e.target.value)}
                  className="size-6 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono">{draftHex}</span>
              </label>
            </div>

            {/* Step 2: Upload from Device OR Paste URL */}
            <p className="pt-2 text-xs font-medium text-ink">2. Attach image(s) for “{draftColor || 'color'}”</p>
            <div className="grid grid-cols-2 border border-line bg-paper p-0.5">
              <button
                type="button"
                onClick={() => setImageMode('upload')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 text-xs font-medium transition ${
                  imageMode === 'upload' ? 'bg-panel text-earth' : 'text-muted hover:text-ink'
                }`}
              >
                <AppIcon name="upload" size={15} />
                Upload Device
              </button>
              <button
                type="button"
                onClick={() => setImageMode('url')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 text-xs font-medium transition ${
                  imageMode === 'url' ? 'bg-panel text-earth' : 'text-muted hover:text-ink'
                }`}
              >
                <AppIcon name="link" size={15} />
                Image URL
              </button>
            </div>

            {imageMode === 'upload' ? (
              <label className="flex min-h-16 cursor-pointer flex-col items-center justify-center border border-dashed border-line bg-canvas px-3 py-3 text-center text-xs text-muted transition hover:border-earth hover:text-ink">
                <AppIcon name="upload" size={18} className="mb-1 text-earth" />
                <span className="font-medium text-ink">
                  {uploading
                    ? 'Uploading & verifying image(s)…'
                    : 'Select one or multiple JPEG / PNG / WebP files'}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handleFilesUpload}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="https://images.example.com/garment.jpg"
                  className={UI_CLASSES.input}
                />
                <button
                  type="button"
                  onClick={handleAddUrlImage}
                  className={`${UI_CLASSES.outline} shrink-0`}
                >
                  <AppIcon name="plus" size={16} />
                  Add
                </button>
              </div>
            )}
          </div>

          {/* Added Images List */}
          <div className="mt-3 max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {images.map((img, idx) => (
              <div
                key={img.uid}
                className="flex items-center gap-3 border border-line bg-paper p-2.5 text-xs"
              >
                <ProductImage
                  src={img.url}
                  alt={`${name || 'Product'} — ${img.color}`}
                  className="h-16 w-12 shrink-0 object-cover object-top"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`Hex color for image ${idx + 1}`}
                      value={img.colorHex}
                      onChange={(e) => updateImageColor(img.uid, img.color, e.target.value)}
                      className="size-5 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <input
                      type="text"
                      aria-label={`Color name for image ${idx + 1}`}
                      value={img.color}
                      maxLength={40}
                      onChange={(e) => updateImageColor(img.uid, e.target.value)}
                      className="min-h-8 w-full border border-line bg-canvas px-2 text-xs text-ink"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span>{idx === 0 ? 'Primary cover photo' : `Photo #${idx + 1}`}</span>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => promoteToPrimary(img.uid)}
                        className="text-earth hover:underline"
                      >
                        Set as cover
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${img.color} image`}
                  onClick={() => removeImage(img.uid)}
                  className="inline-flex size-9 shrink-0 items-center justify-center text-[#783d37] hover:bg-panel"
                >
                  <AppIcon name="trash" size={16} />
                </button>
              </div>
            ))}

            {!images.length && (
              <p className="border border-dashed border-line bg-paper p-5 text-center text-xs text-muted">
                No images added yet. Choose a color above and upload from your device or add a URL.
              </p>
            )}
          </div>

          <div className="mt-auto flex items-center justify-end gap-2 pt-5">
            <button type="button" onClick={onClose} className={UI_CLASSES.outline}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || !images.length}
              className={UI_CLASSES.primary}
            >
              {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'}
            </button>
          </div>
        </div>
      </form>
    </TramaDialog>
  )
}
