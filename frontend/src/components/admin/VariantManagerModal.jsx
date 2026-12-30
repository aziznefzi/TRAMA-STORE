import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatMoney, getProductColorHex } from '../../data/catalog'
import StatusBadge from '../common/StatusBadge'
import TableHead from '../common/TableHead'
import TramaDialog from '../common/TramaDialog'

export default function VariantManagerModal() {
  const { variantProduct, setVariantProduct, variants, updateProductInventory } = useStore()
  const [saving, setSaving] = useState(false)
  if (!variantProduct) return null

  const productVariants = variants.filter((v) => v.p.id === variantProduct.id)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const entries = Array.from(new FormData(e.currentTarget).entries())
      await updateProductInventory(variantProduct, entries)
    } finally {
      setSaving(false)
    }
  }

  return (
    <TramaDialog title={variantProduct.name} close={() => setVariantProduct(null)} kind="wide">
      <form onSubmit={handleSubmit}>
        <p className="p-5 text-sm text-muted">
          Review SKU, unit price, and available stock for each variant. Changes save directly to PostgreSQL.
        </p>

        <div className="max-h-[53vh] overflow-auto">
          <table className="w-full min-w-[570px] text-left text-sm">
            <TableHead cols={['Color', 'Size', 'SKU', 'Stock', 'Price']} />
            <tbody>
              {productVariants.map(({ p, c, s, sku, count }) => {
                const key = `${p.id}::${c}::${s}`
                return (
                  <tr key={key} className="border-t border-line">
                    <td className="px-5 py-2">
                      <span
                        className="inline-block size-3 rounded-full border border-[#8b8276]"
                        style={{ background: getProductColorHex(p, c) }}
                      />{' '}
                      {c}
                    </td>
                    <td className="px-5 py-2">{s}</td>
                    <td className="px-5 py-2 text-muted">{sku}</td>
                    <td className="px-5 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`Stock for ${c}, ${s}`}
                          name={key}
                          type="number"
                          min="0"
                          max="9999"
                          required
                          defaultValue={count}
                          className="min-h-11 w-20 shrink-0 border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted"
                        />
                        {count <= 2 && (
                          <StatusBadge status={count ? 'Low Stock' : 'Out of Stock'} />
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-2">{formatMoney(p.price)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end border-t border-line p-4">
          <button type="submit" disabled={saving} className={UI_CLASSES.primary}>
            {saving ? 'Saving…' : 'Save stock'}
          </button>
        </div>
      </form>
    </TramaDialog>
  )
}
