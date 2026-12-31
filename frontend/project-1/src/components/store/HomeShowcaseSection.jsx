import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import EmptyState from '../common/EmptyState'
import ProductCard from './ProductCard'

export default function HomeShowcaseSection() {
  const {
    products,
    productsLoading,
    productsError,
    homeShowcase,
    openProducts,
    refreshProducts,
    setQuickProduct,
  } = useStore()

  const featuredItems = homeShowcase.items
  const totalCount = products.length
  const isAuto = homeShowcase.mode === 'auto'

  const handleOpenAll = (event) => {
    event.preventDefault()
    openProducts('All pieces')
  }

  return (
    <section
      id="catalog"
      className="mx-auto max-w-[1800px] scroll-mt-[74px] px-5 pt-11 pb-16 sm:px-10 lg:px-12 lg:pt-14"
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[.2em] text-earth uppercase">
            <span aria-hidden="true">✦</span> The Atelier Edit
          </p>
          <h2 className="font-serif text-[clamp(3.1rem,4.1vw,5.2rem)] leading-[.9] font-medium tracking-[-.045em] text-ink">
            {isAuto ? 'Latest Arrivals' : 'Selected Pieces'}
          </h2>
          <p className="mt-3 max-w-xl text-sm text-muted">
            {isAuto
              ? 'Our four most recent releases — enduring silhouettes made to be worn on repeat.'
              : 'Four signature pieces curated directly by the TRAMA atelier.'}
          </p>
        </div>

        <a href="/products" onClick={handleOpenAll} className={UI_CLASSES.outline}>
          <span>
            View all {totalCount > 0 ? `${totalCount} ` : ''}pieces
          </span>
          <AppIcon name="arrow" size={16} />
        </a>
      </div>

      {productsLoading && !products.length ? (
        <p className="py-20 text-center text-sm tracking-[.12em] text-muted uppercase">
          Loading garments…
        </p>
      ) : featuredItems.length ? (
        <>
          <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-7 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {featuredItems.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onOpen={(selectedColor) => setQuickProduct({ p: product, color: selectedColor })}
              />
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <p className="text-sm text-muted">
              Showing {featuredItems.length} of {totalCount}{' '}
              {totalCount === 1 ? 'piece' : 'pieces'} in the collection.
            </p>
            <a href="/products" onClick={handleOpenAll} className={UI_CLASSES.primary}>
              Explore All Pieces
              <AppIcon name="arrow" size={17} />
            </a>
          </div>
        </>
      ) : (
        <div className="mt-8">
          <EmptyState
            message="No garments available right now."
            detail={
              productsError ||
              'The collection is currently empty. Check back soon or refresh.'
            }
            onRefresh={refreshProducts}
            refreshing={productsLoading}
          />
        </div>
      )}
    </section>
  )
}
