import { useStore } from '../../context/StoreContext'
import { COLOR_HEX, PRODUCT_TYPES, SIZES, UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ColorSwatch from '../common/ColorSwatch'
import EmptyState from '../common/EmptyState'
import FilterSelect from '../common/FilterSelect'
import ProductCard from './ProductCard'

export default function CatalogSection() {
  const {
    group,
    query,
    category,
    setCategory,
    filterSize,
    setFilterSize,
    filterColor,
    setFilterColor,
    price,
    setPrice,
    sort,
    setSort,
    filtersOpen,
    setFiltersOpen,
    products,
    productsLoading,
    productsError,
    availableColors,
    visibleProducts,
    hasActiveFilters,
    browse,
    refreshProducts,
    setQuickProduct,
  } = useStore()

  const heading = query
    ? 'Search results'
    : ['Men', 'Women'].includes(group)
      ? group
      : group === 'New Arrivals'
        ? 'New Arrivals'
        : 'All Pieces'

  const subtitle = query
    ? `Pieces matching “${query}”`
    : 'The complete TRAMA catalog — enduring silhouettes, crafted in small runs.'

  const colorOptions = availableColors.length
    ? availableColors
    : Object.entries(COLOR_HEX)

  return (
    <section
      id="catalog"
      className="mx-auto max-w-[1800px] scroll-mt-[74px] px-5 pt-4 pb-16 sm:px-10 lg:px-12 lg:pt-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[.2em] text-earth uppercase">
            <span aria-hidden="true">✦</span> Full Collection
          </p>
          <h1 className="font-serif text-[clamp(3.1rem,4.1vw,5.2rem)] leading-[.9] font-medium tracking-[-.045em]">
            {heading}
          </h1>
          <p className="mt-3 text-sm text-muted">{subtitle}</p>
        </div>
        <span aria-live="polite" className="pb-1 text-sm text-muted">
          {visibleProducts.length} {visibleProducts.length === 1 ? 'piece' : 'pieces'}
        </span>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Collection groups">
        {['All pieces', 'New Arrivals', 'Women', 'Men', 'Collections'].map((tab) => {
          const active = !query && group === tab
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => browse(tab)}
              className={`min-h-11 border px-4 text-sm transition ${
                active
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-line bg-paper text-ink hover:border-muted'
              }`}
            >
              {tab}
            </button>
          )
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line py-2.5">
        <button
          type="button"
          className={`${UI_CLASSES.outline} bg-transparent`}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <AppIcon name="sliders" size={17} /> Filters
        </button>

        {filtersOpen && (
          <>
            <FilterSelect
              name="Category"
              value={category}
              onChange={setCategory}
              options={PRODUCT_TYPES.map((t) => [t, t])}
            />
            <FilterSelect
              name="Size"
              value={filterSize}
              onChange={setFilterSize}
              options={SIZES.map((s) => [s, s])}
            />
            <details className="relative">
              <summary className="flex min-h-11 list-none items-center gap-2 px-2 text-sm text-ink hover:text-earth">
                {filterColor || 'Color'} <AppIcon name="down" size={16} />
              </summary>
              <div className="absolute top-full z-10 flex w-44 flex-wrap border border-line bg-paper p-2">
                <button
                  type="button"
                  className="min-h-11 w-full text-left text-sm text-ink hover:text-earth"
                  onClick={(e) => {
                    setFilterColor('')
                    e.currentTarget.closest('details')?.removeAttribute('open')
                  }}
                >
                  All colors
                </button>
                {colorOptions.map(([colorName, hex]) => (
                  <ColorSwatch
                    key={colorName}
                    value={colorName}
                    hex={hex}
                    selected={colorName === filterColor}
                    onClick={() => setFilterColor(colorName)}
                  />
                ))}
              </div>
            </details>
            <FilterSelect
              name="Price"
              value={price}
              onChange={setPrice}
              options={[
                ['under', 'Under $200'],
                ['over', '$200 and over'],
              ]}
            />
          </>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            className="min-h-11 px-2 text-sm text-earth underline"
            onClick={() => browse(group)}
          >
            Clear
          </button>
        )}

        <div className="ml-auto">
          <FilterSelect
            name="Sort by: Featured"
            value={sort}
            onChange={setSort}
            options={[
              ['asc', 'Price: Low to high'],
              ['desc', 'Price: High to low'],
            ]}
          />
        </div>
      </div>

      {productsLoading && !products.length ? (
        <p className="py-20 text-center text-sm tracking-[.12em] text-muted uppercase">
          Loading garments…
        </p>
      ) : visibleProducts.length ? (
        <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-7 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onOpen={(selectedColor) => setQuickProduct({ p: product, color: selectedColor })}
            />
          ))}
        </div>
      ) : products.length === 0 ? (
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
      ) : (
        <div className="mt-8">
          <EmptyState
            message="No garments match these filters."
            detail="Try adjusting your filters or refresh the catalog."
            onRefresh={refreshProducts}
            refreshing={productsLoading}
            actionLabel="Clear filters"
            onAction={() => browse(group)}
          />
        </div>
      )}
    </section>
  )
}
