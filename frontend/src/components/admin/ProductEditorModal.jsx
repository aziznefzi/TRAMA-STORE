import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import {
  COLOR_HEX,
  PRODUCT_CATEGORIES,
  PRODUCT_TYPES,
  UI_CLASSES,
} from '../../data/catalog'
import { storeApi } from '../../services/storeApi'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import ProductImage from '../common/ProductImage'
import TramaDialog from '../common/TramaDialog'

const ALL_COLORS = Object.keys(COLOR_HEX)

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
  const [colors, setColors] = useState(product?.colors?.length ? product.colors : ['Charcoal'])
  const [defaultStock, setDefaultStock] = useState('6')

  // Dual image source: upload from device OR external/local URL
  const [imageMode, setImageMode] = useState(
    product?.imageUrl?.startsWith('https://') ? 'url' : 'upload',
  )
  const [imageUrl, setImageUrl] = useState(product?.imageUrl || '')
  const [uploading, setUploading] = useState(false)
  const [uploadMeta, setUploadMeta] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const toggleColor = (color) => {
    setColors((prev) =>
      prev.includes(color)
        ? prev.length > 1
          ? prev.filter((c) => c !== color)
          : prev
        : [...prev, color],
    )
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setUploading(true)
    setUploadMeta('')
    try {
      const saved = await storeApi.uploadProductImage(file)
      setImageUrl(saved.imageUrl)
      setUploadMeta(`${file.name} (${Math.max(1, Math.round(saved.bytes / 1024))} KB)`)
    } catch (err) {
      setError(err.message || 'Image upload failed.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!imageUrl.trim()) {
      setError('Please upload a product image from your device or paste an HTTPS image URL.')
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
        imageUrl: imageUrl.trim(),
        badge: badge.trim(),
        note: note.trim(),
        colors,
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
      <form onSubmit={handleSubmit} className="grid gap-6 p-6 md:grid-cols-[1.25fr_0.95fr]">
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

          <div>
            <p className="text-sm text-ink">
              Available Colors <span className="text-muted">({colors.join(', ')})</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center">
              {ALL_COLORS.map((color) => (
                <ColorSwatch
                  key={color}
                  value={color}
                  selected={colors.includes(color)}
                  onClick={() => toggleColor(color)}
                />
              ))}
            </div>
          </div>

          <label className="block text-sm text-ink">
            Editorial Description
            <textarea
              rows={3}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Cut, material, and silhouette details..."
              className={`${UI_CLASSES.input} mt-2 py-2`}
            />
          </label>
        </div>

        {/* Right Column: Dual Image Source (Device Upload OR Image URL) + Preview */}
        <div className="flex flex-col border border-line bg-panel p-4">
          <p className="text-xs font-semibold tracking-[.16em] text-earth uppercase">
            Product Imagery
          </p>

          <div className="mt-3 grid grid-cols-2 border border-line bg-paper p-0.5">
            <button
              type="button"
              onClick={() => setImageMode('upload')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 text-xs font-medium transition ${
                imageMode === 'upload' ? 'bg-panel text-earth' : 'text-muted hover:text-ink'
              }`}
            >
              <AppIcon name="upload" size={16} />
              Upload Device
            </button>
            <button
              type="button"
              onClick={() => setImageMode('url')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 text-xs font-medium transition ${
                imageMode === 'url' ? 'bg-panel text-earth' : 'text-muted hover:text-ink'
              }`}
            >
              <AppIcon name="link" size={16} />
              Image URL
            </button>
          </div>

          {imageMode === 'upload' ? (
            <div className="mt-3">
              <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center border border-dashed border-line bg-paper px-4 py-4 text-center text-xs text-muted transition hover:border-earth hover:text-ink">
                <AppIcon name="upload" size={20} className="mb-1 text-earth" />
                <span className="font-medium text-ink">
                  {uploading ? 'Uploading & verifying image…' : 'Choose JPEG, PNG, or WebP (max 5 MB)'}
                </span>
                {uploadMeta && <span className="mt-1 text-earth">{uploadMeta}</span>}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          ) : (
            <label className="mt-3 block text-xs text-ink">
              Direct Image URL (HTTPS)
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://images.example.com/garment.jpg"
                className={`${UI_CLASSES.input} mt-1.5`}
              />
            </label>
          )}

          <div className="mt-4 overflow-hidden border border-line bg-paper">
            <ProductImage
              src={imageUrl}
              alt={name || 'Product preview'}
              className="aspect-[4/5] max-h-[280px] w-full object-cover object-top"
            />
          </div>

          <div className="mt-auto flex items-center justify-end gap-2 pt-5">
            <button type="button" onClick={onClose} className={UI_CLASSES.outline}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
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
