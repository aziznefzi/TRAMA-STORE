import { useStore } from '../../context/StoreContext'
import { PRODUCTS, SIZES, UI_CLASSES, formatMoney } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ProductImage from '../common/ProductImage'

export default function ProductsVariantsGrid() {
  const { adminMatch, setVariantProduct } = useStore()

  const matched = PRODUCTS.filter((p) => adminMatch(`${p.name} ${p.category} ${p.type}`))

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {matched.map((product) => (
        <article key={product.id} className="border border-line bg-paper">
          <ProductImage
            id={product.id}
            alt={product.name}
            className="aspect-square w-full object-cover object-top"
          />
          <div className="p-4">
            <h2 className="font-serif text-2xl font-medium">{product.name}</h2>
            <p className="mt-1 text-sm text-muted">
              {product.colors.length * SIZES.length} variants · {formatMoney(product.price)}
            </p>
            <button
              type="button"
              className={`${UI_CLASSES.outline} mt-4 w-full`}
              onClick={() => setVariantProduct(product)}
            >
              Manage variants <AppIcon name="arrow" size={16} />
            </button>
          </div>
        </article>
      ))}
      {!matched.length && <p className="text-sm text-muted">No matching products.</p>}
    </div>
  )
}
